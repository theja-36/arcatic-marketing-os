-- Arcatic Marketing OS — 0035 brand-access guards, brand-scoped media storage, one trial grant per person
--
-- Found by the 2026-12-01 code audit:
--   1. A member limited to some brands who holds member.update (an admin) could lift their own limit,
--      lift anyone else's, or add brand_members rows for themselves, straight through PostgREST:
--      guard_member_rank (0022) skips acting on yourself and brand_members had no guard at all.
--   2. Media storage policies checked only the workspace (first path segment), so a member limited to
--      some brands could list, download and (editors) overwrite every brand's files through the Storage API.
--   3. create_organization granted 100 trial credits on every call, so one person could farm credits
--      by creating organisations.
--
-- Rollback:
--   drop trigger workspace_members_brand_guard on public.workspace_members; drop function app.guard_brand_restriction();
--   drop trigger brand_members_guard on public.brand_members; drop function app.guard_brand_members();
--   re-run the media_* storage policies from 0006 and drop function app.media_object_perm(text, text);
--   re-run public.create_organization from 0006 and public.accept_invite from 0033.

-- ---------------------------------------------------------------------------
-- 1a. Only someone with access to every brand changes a member's brand limit, and never their own.
-- ---------------------------------------------------------------------------
create or replace function app.guard_brand_restriction() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  actor_limited boolean;
begin
  if new.brand_restricted is not distinct from old.brand_restricted
     or uid is null   -- service role (the API checks API keys itself)
     or coalesce(current_setting('app.trusted_membership_write', true), '') = 'on' then
    return new;
  end if;
  if new.user_id = uid then
    raise exception 'forbidden: you can''t change your own brand access' using errcode = '42501';
  end if;
  select m.brand_restricted into actor_limited
    from public.workspace_members m
   where m.workspace_id = new.workspace_id and m.user_id = uid and m.status = 'active';
  if actor_limited is distinct from false then
    raise exception 'forbidden: your access is limited to some brands, so someone with access to all of them has to do this' using errcode = '42501';
  end if;
  return new;
end $$;

revoke all on function app.guard_brand_restriction() from public, anon;

drop trigger if exists workspace_members_brand_guard on public.workspace_members;
create trigger workspace_members_brand_guard
  before update of brand_restricted on public.workspace_members
  for each row execute function app.guard_brand_restriction();

-- ---------------------------------------------------------------------------
-- 1b. brand_members: same rule, plus the rank rules of 0001/0022 for the member and any per-brand role.
-- ---------------------------------------------------------------------------
create or replace function app.guard_brand_members() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  ws uuid := coalesce(new.workspace_id, old.workspace_id);
  actor_rank int;
  actor_limited boolean;
  target uuid;
  target_rank int;
begin
  if uid is null or coalesce(current_setting('app.trusted_membership_write', true), '') = 'on' then
    return coalesce(new, old);
  end if;
  -- rows removed because their brand or membership is going away (cascades, leaving a workspace)
  if tg_op = 'DELETE'
     and (not exists (select 1 from public.workspace_members m where m.workspace_id = old.workspace_id and m.user_id = old.user_id)
          or not exists (select 1 from public.brands b where b.id = old.brand_id)) then
    return old;
  end if;

  select r.rank, m.brand_restricted into actor_rank, actor_limited
    from public.workspace_members m join public.roles r on r.key = m.role
   where m.workspace_id = ws and m.user_id = uid and m.status = 'active';
  if actor_rank is null or actor_limited is distinct from false then
    raise exception 'forbidden: your access is limited to some brands, so someone with access to all of them has to do this' using errcode = '42501';
  end if;

  foreach target in array array_remove(array[case when tg_op <> 'INSERT' then old.user_id end, case when tg_op <> 'DELETE' then new.user_id end], null) loop
    if target = uid then
      raise exception 'forbidden: you can''t change your own brand access' using errcode = '42501';
    end if;
    select r.rank into target_rank
      from public.workspace_members m join public.roles r on r.key = m.role
     where m.workspace_id = ws and m.user_id = target;
    if target_rank > actor_rank then
      raise exception 'forbidden: cannot change brand access for a member ranked above you' using errcode = '42501';
    end if;
  end loop;

  if (tg_op <> 'DELETE' and (select r.rank from public.roles r where r.key = new.role) > actor_rank)
     or (tg_op <> 'INSERT' and (select r.rank from public.roles r where r.key = old.role) > actor_rank) then
    raise exception 'forbidden: cannot give or change a brand role above your own' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

revoke all on function app.guard_brand_members() from public, anon;

drop trigger if exists brand_members_guard on public.brand_members;
create trigger brand_members_guard
  before insert or update or delete on public.brand_members
  for each row execute function app.guard_brand_members();

-- accept_invite (0033) wrote the invited person's brand rows after switching the trusted flag off; the
-- guard above would refuse them (people never change their own brand access). Same function, flag kept on.
create or replace function public.accept_invite(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  inv public.workspace_invites;
  user_email text;
  b uuid;
  seats int;
begin
  if uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  select * into inv from public.workspace_invites
   where token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
   for update;
  if not found or inv.accepted_at is not null or inv.revoked_at is not null or inv.expires_at < now() then
    raise exception 'not_found: invite is invalid or expired' using errcode = 'P0002';
  end if;
  select email into user_email from auth.users where id = uid;
  if lower(user_email) <> lower(inv.email::text) then
    raise exception 'forbidden: invite was sent to a different email' using errcode = '42501';
  end if;

  -- Invitations can outnumber free seats, so the plan's limit is checked again here. Locking the
  -- subscription row stops two people taking the last seat at the same moment.
  select (p.limits->>'max_seats')::int into seats
    from public.subscriptions s join public.plans p on p.key = s.plan_key
   where s.workspace_id = inv.workspace_id
     for update of s;
  if seats is not null
     and not exists (select 1 from public.workspace_members where workspace_id = inv.workspace_id and user_id = uid)
     and (select count(*) from public.workspace_members where workspace_id = inv.workspace_id) >= seats then
    raise exception 'plan_limit: This workspace has no free seat (its plan allows %). Ask whoever invited you to make room.', seats;
  end if;

  perform set_config('app.trusted_membership_write', 'on', true);
  insert into public.workspace_members (workspace_id, user_id, role, invited_by, brand_restricted)
  values (inv.workspace_id, uid, inv.role, inv.invited_by, coalesce(array_length(inv.brand_ids, 1), 0) > 0)
  on conflict (workspace_id, user_id) do nothing;
  if inv.brand_ids is not null then
    foreach b in array inv.brand_ids loop
      insert into public.brand_members (brand_id, workspace_id, user_id)
      values (b, inv.workspace_id, uid) on conflict do nothing;
    end loop;
  end if;
  perform set_config('app.trusted_membership_write', 'off', true);

  update public.workspace_invites set accepted_at = now() where id = inv.id;
  return inv.workspace_id;
end $$;

-- ---------------------------------------------------------------------------
-- 2. Media storage follows brand access. Object paths are <workspace>/<brand id or _>/<asset id>/<file>;
--    "_" holds workspace-level files and uses the workspace rule, like app.can for rows without a brand.
-- ---------------------------------------------------------------------------
create or replace function app.media_object_perm(p_name text, p_perm text) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare
  parts text[] := string_to_array(p_name, '/');
  uuid_re constant text := '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';
begin
  if coalesce(array_length(parts, 1), 0) < 3 or parts[1] !~ uuid_re then
    return false;
  end if;
  if parts[2] = '_' then
    return app.has_permission(parts[1]::uuid, p_perm);
  end if;
  if parts[2] !~ uuid_re then
    return false;
  end if;
  return app.brand_perm(parts[1]::uuid, parts[2]::uuid, p_perm);
end $$;

revoke all on function app.media_object_perm(text, text) from public, anon;
grant execute on function app.media_object_perm(text, text) to authenticated;

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    drop policy if exists media_read on storage.objects;
    drop policy if exists media_insert on storage.objects;
    drop policy if exists media_update on storage.objects;
    drop policy if exists media_delete on storage.objects;
    execute $p$
      create policy media_read on storage.objects for select to authenticated using (
        bucket_id = 'media' and app.media_object_perm(name, 'media.read'))
    $p$;
    execute $p$
      create policy media_insert on storage.objects for insert to authenticated with check (
        bucket_id = 'media' and app.media_object_perm(name, 'media.create'))
    $p$;
    execute $p$
      create policy media_update on storage.objects for update to authenticated using (
        bucket_id = 'media' and app.media_object_perm(name, 'media.update'))
    $p$;
    execute $p$
      create policy media_delete on storage.objects for delete to authenticated using (
        bucket_id = 'media' and app.media_object_perm(name, 'media.delete'))
    $p$;
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 3. Trial credits once per person. Later organisations still start on the trial plan, with no credits.
-- ---------------------------------------------------------------------------
create or replace function public.create_organization(
  p_org_name text,
  p_workspace_name text,
  p_workspace_slug text,
  p_country text default 'IN',
  p_currency text default 'INR'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  org_id uuid;
  ws_id uuid;
begin
  if uid is null then
    raise exception 'unauthenticated' using errcode = '42501';
  end if;
  -- the auth trigger normally creates this row; guard for users created before it existed
  insert into public.users (id, email)
  select uid, coalesce((select email from auth.users where id = uid), '')
  on conflict (id) do nothing;

  -- one person creating organisations at the same moment is counted one at a time
  perform pg_advisory_xact_lock(hashtextextended('create_organization:' || uid::text, 0));

  insert into public.organizations (name, country, created_by)
  values (p_org_name, p_country, uid) returning id into org_id;

  insert into public.workspaces (organization_id, name, slug, currency)
  values (org_id, p_workspace_name, lower(p_workspace_slug), p_currency) returning id into ws_id;

  perform set_config('app.trusted_membership_write', 'on', true);
  insert into public.workspace_members (workspace_id, user_id, role) values (ws_id, uid, 'owner');
  perform set_config('app.trusted_membership_write', 'off', true);

  insert into public.subscriptions (workspace_id, plan_key, status) values (ws_id, 'trial', 'trialing');
  if not exists (select 1 from public.organizations o where o.created_by = uid and o.id <> org_id) then
    perform public.grant_credits(ws_id, 100, 'grant', 'trial:' || ws_id::text, uid);
  end if;
  return ws_id;
end $$;

revoke all on function public.create_organization(text, text, text, text, text) from public, anon;
grant execute on function public.create_organization(text, text, text, text, text) to authenticated;
