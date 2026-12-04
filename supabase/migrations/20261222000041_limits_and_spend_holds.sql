-- Arcatic Marketing OS — 0041 plan limits in force, brand limit in the database, AI spend holds
--
-- From the audit of 2026-12-04 (docs/evidence/local-programme/audit-20261204.md):
-- 1. A plan started but not paid yet (status 'incomplete') unlocked the new plan's limits at once, and they
--    stayed if the first invoice never got paid. Limits in force are now the trial's until it is paid, and a
--    scheduled downgrade's smaller counted limits apply from when it is scheduled.
-- 2. max_brands was checked only by POST /brands (count, then insert, no lock). brands_insert (0006) with the
--    grants of 0020 let a member insert straight through PostgREST, and brands_update let them restore a
--    deleted brand, so a one-brand plan could hold any number of brands.
-- 3. The AI spending limits were checked against what was already spent, so paid calls running at the same
--    time on different workers could all pass. A call now holds its worst-case cost in the database first.
--
-- Rollback:
--   drop trigger brands_limit_insert on public.brands; drop trigger brands_limit_update on public.brands;
--   drop function app.guard_brand_limit(); drop function app.limits_in_force(uuid);
--   drop function public.ai_hold_spend(text, uuid, uuid, boolean, timestamptz, bigint, bigint, bigint);
--   drop function public.ai_release_spend(uuid); drop table public.ai_spend_holds;

-- ---------------------------------------------------------------- 1. limits in force
-- Same rule as apps/api/src/plan-limits.ts.
create or replace function app.limits_in_force(p_workspace uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case
    when s.status = 'incomplete' then coalesce((select t.limits from public.plans t where t.key = 'trial'), '{}'::jsonb)
    when n.limits is null then coalesce(p.limits, '{}'::jsonb)
    else coalesce(p.limits, '{}'::jsonb) || (
      select coalesce(jsonb_object_agg(k, least((p.limits->>k)::numeric, (n.limits->>k)::numeric)), '{}'::jsonb)
        from unnest(array['max_brands', 'max_seats', 'max_connected_accounts']) k
       where p.limits ? k and n.limits ? k)
  end
  from public.subscriptions s
  join public.plans p on p.key = s.plan_key
  left join public.plans n on n.key = s.pending_plan_key
  where s.workspace_id = p_workspace
$$;
revoke all on function app.limits_in_force(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- 2. max_brands
create or replace function app.guard_brand_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  max_brands int;
begin
  -- Only a row that becomes a live brand in a workspace adds to its count: a new brand, a restored one,
  -- or one moved to another workspace.
  if new.deleted_at is not null
     or (tg_op = 'UPDATE' and old.deleted_at is null and new.workspace_id = old.workspace_id) then
    return new;
  end if;
  -- BEFORE triggers run ahead of RLS's WITH CHECK. A signed-in person without the permission is left to
  -- RLS, so they get its error rather than a plan message, and can't lock another workspace's subscription.
  if (select auth.uid()) is not null
     and not (case when tg_op = 'INSERT' then app.has_permission(new.workspace_id, 'brand.create')
                   else app.brand_perm(new.workspace_id, new.id, 'brand.update') end) then
    return new;
  end if;

  -- Locking the subscription row stops two requests taking the last brand at the same moment
  -- (as accept_invite does for seats). No subscription or no max_brands means no limit.
  perform 1 from public.subscriptions s where s.workspace_id = new.workspace_id for update;
  max_brands := (app.limits_in_force(new.workspace_id)->>'max_brands')::int;
  if max_brands is not null
     and (select count(*) from public.brands b
           where b.workspace_id = new.workspace_id and b.deleted_at is null and b.id <> new.id) >= max_brands then
    raise exception 'plan_limit: Your plan allows % %. Upgrade in Settings → Billing to add more.',
      max_brands, case when max_brands = 1 then 'brand' else 'brands' end;
  end if;
  return new;
end $$;
revoke all on function app.guard_brand_limit() from public, anon;

drop trigger if exists brands_limit_insert on public.brands;
create trigger brands_limit_insert
  before insert on public.brands
  for each row execute function app.guard_brand_limit();

drop trigger if exists brands_limit_update on public.brands;
create trigger brands_limit_update
  before update of deleted_at, workspace_id on public.brands
  for each row execute function app.guard_brand_limit();

-- ---------------------------------------------------------------- 3. AI spend holds
-- One row per paid model call in flight: its worst-case cost, until its real cost is in ai_usage.
create table public.ai_spend_holds (
  id         uuid primary key default gen_random_uuid(),
  day_key    text not null,          -- whose daily limit: 'managed' or 'byo:<workspace>' plus the UTC day
  job_id     uuid,                   -- the run whose limit it also counts against
  micros     bigint not null check (micros >= 0),
  expires_at timestamptz not null    -- a worker that died mid-call can't hold money for ever
);
create index ai_spend_holds_day on public.ai_spend_holds (day_key);
create index ai_spend_holds_job on public.ai_spend_holds (job_id) where job_id is not null;
alter table public.ai_spend_holds enable row level security;
revoke all on public.ai_spend_holds from anon, authenticated;

-- Spent + held + this call must stay within the day's and the run's limits; checked and held under one lock.
create function public.ai_hold_spend(p_day_key text, p_job uuid, p_workspace uuid, p_byo boolean, p_since timestamptz,
                                     p_worst bigint, p_day_limit bigint, p_run_limit bigint)
returns jsonb language plpgsql set search_path = '' as $$
declare
  spent bigint;
  held bigint;
  hold_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('ai-spend:' || p_day_key, 0));
  delete from public.ai_spend_holds where expires_at < clock_timestamp();

  spent := case when p_byo
    then (select coalesce(sum(cost_usd_micros), 0) from public.ai_usage where workspace_id = p_workspace and mode = 'byo' and created_at >= p_since)
    else public.ai_spend_micros(p_since, null) end;
  select coalesce(sum(micros), 0) into held from public.ai_spend_holds where day_key = p_day_key;
  if spent + held + p_worst > p_day_limit then return jsonb_build_object('ok', false, 'reason', 'day'); end if;

  if p_job is not null and p_run_limit is not null then
    select coalesce(sum(cost_usd_micros), 0) into spent from public.ai_usage where job_id = p_job;
    select coalesce(sum(micros), 0) into held from public.ai_spend_holds where job_id = p_job;
    if spent + held + p_worst > p_run_limit then return jsonb_build_object('ok', false, 'reason', 'run'); end if;
  end if;

  insert into public.ai_spend_holds (day_key, job_id, micros, expires_at)
  values (p_day_key, p_job, p_worst, clock_timestamp() + interval '30 minutes')
  returning id into hold_id;
  return jsonb_build_object('ok', true, 'id', hold_id);
end $$;

-- Called once the call's real cost is in ai_usage (or it failed).
create function public.ai_release_spend(p_id uuid) returns void
language sql set search_path = '' as $$
  delete from public.ai_spend_holds where id = p_id
$$;

revoke all on function public.ai_hold_spend(text, uuid, uuid, boolean, timestamptz, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.ai_release_spend(uuid) from public, anon, authenticated;
grant execute on function public.ai_hold_spend(text, uuid, uuid, boolean, timestamptz, bigint, bigint, bigint) to service_role;
grant execute on function public.ai_release_spend(uuid) to service_role;
grant select, insert, delete on public.ai_spend_holds to service_role;
