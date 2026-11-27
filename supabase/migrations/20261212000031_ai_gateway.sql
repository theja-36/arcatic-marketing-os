-- 0031 — AI gateway: which model does which job, connected accounts, and request limits.
-- Everything here is server only (service role); the API decides what a person may see.
-- Rollback:
--   drop function public.ai_claim_request(text, integer, integer, uuid, integer);
--   drop table public.ai_request_log, public.workspace_ai_connections, public.ai_model_routes;
--   alter table public.ai_usage drop column gateway, drop column mode, drop column requested_model;
--   (and restore ai_spend_micros from 0027)

-- A row with no workspace is this installation's default; a workspace row overrides it for that workspace.
create table public.ai_model_routes (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces(id) on delete cascade,
  task         text not null check (task in ('extraction','strategy','drafting','rewrite','embeddings')),
  model        text not null check (length(model) between 3 and 200),
  spec         jsonb not null,   -- what was known about the model when it was chosen
  updated_by   uuid,
  updated_at   timestamptz not null default now(),
  unique nulls not distinct (workspace_id, task)
);

-- A workspace's own OpenRouter key, encrypted by the application. Removing the row disconnects.
create table public.workspace_ai_connections (
  workspace_id   uuid primary key references public.workspaces(id) on delete cascade,
  gateway        text not null default 'openrouter' check (gateway = 'openrouter'),
  key_ciphertext text not null,
  key_label      text,
  connected_by   uuid,
  connected_at   timestamptz not null default now()
);

-- One row per request sent to a model service, written before it is sent.
create table public.ai_request_log (
  id     bigint generated always as identity primary key,
  bucket text not null,        -- whose account the limit belongs to
  job_id uuid,
  at     timestamptz not null default now()
);
create index ai_request_log_bucket_time on public.ai_request_log (bucket, at);
create index ai_request_log_job on public.ai_request_log (job_id) where job_id is not null;

alter table public.ai_model_routes enable row level security;
alter table public.workspace_ai_connections enable row level security;
alter table public.ai_request_log enable row level security;
revoke all on public.ai_model_routes, public.workspace_ai_connections, public.ai_request_log from anon, authenticated;

alter table public.ai_usage
  add column gateway text,
  add column mode text check (mode in ('managed','byo')),
  add column requested_model text;

-- Takes a place in the queue for one request, or says why not. Limits of null are not checked.
-- Days are UTC days, as the model services count them.
create function public.ai_claim_request(p_bucket text, p_per_minute integer, p_per_day integer, p_job uuid default null, p_per_job integer default null)
returns jsonb language plpgsql set search_path = '' as $$
declare
  n integer;
  oldest timestamptz;
  t timestamptz := clock_timestamp();
begin
  perform pg_advisory_xact_lock(hashtextextended('ai:' || p_bucket, 0));
  if p_job is not null and p_per_job is not null then
    select count(*) into n from public.ai_request_log where job_id = p_job;
    if n >= p_per_job then return jsonb_build_object('ok', false, 'reason', 'job'); end if;
  end if;
  if p_per_day is not null then
    select count(*) into n from public.ai_request_log where bucket = p_bucket and at >= date_trunc('day', t, 'UTC');
    if n >= p_per_day then return jsonb_build_object('ok', false, 'reason', 'day'); end if;
  end if;
  if p_per_minute is not null then
    select count(*), min(at) into n, oldest from public.ai_request_log where bucket = p_bucket and at > t - interval '60 seconds';
    if n >= p_per_minute then
      return jsonb_build_object('ok', false, 'reason', 'minute', 'wait_ms', greatest(250, (extract(epoch from (oldest + interval '60 seconds' - t)) * 1000)::integer));
    end if;
  end if;
  insert into public.ai_request_log (bucket, job_id, at) values (p_bucket, p_job, t);
  delete from public.ai_request_log where bucket = p_bucket and at < t - interval '35 days';
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.ai_claim_request(text, integer, integer, uuid, integer) from public, anon, authenticated;
grant execute on function public.ai_claim_request(text, integer, integer, uuid, integer) to service_role;

-- The monthly spending limit counts what Arcatic pays, not what a workspace pays on its own account.
create or replace function public.ai_spend_micros(p_since timestamptz, p_workspace uuid default null)
returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(cost_usd_micros), 0)::bigint from public.ai_usage
  where created_at >= p_since and (p_workspace is null or workspace_id = p_workspace) and mode is distinct from 'byo'
$$;
