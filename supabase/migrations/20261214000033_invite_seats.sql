-- Accepting an invitation could take a workspace past its plan's seat limit: only sending one checked it.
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
  perform set_config('app.trusted_membership_write', 'off', true);

  if inv.brand_ids is not null then
    foreach b in array inv.brand_ids loop
      insert into public.brand_members (brand_id, workspace_id, user_id)
      values (b, inv.workspace_id, uid) on conflict do nothing;
    end loop;
  end if;

  update public.workspace_invites set accepted_at = now() where id = inv.id;
  return inv.workspace_id;
end $$;
