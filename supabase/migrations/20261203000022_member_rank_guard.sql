-- 0022: nobody may change or remove a workspace member ranked above themselves (audit D-02).
-- guard_member_role (0001) only limited the NEW role on role changes, so an admin could demote,
-- suspend or delete an owner as long as another owner remained. The API performs the same check for
-- API keys (service role, no auth.uid()).
--
-- Rollback: drop trigger workspace_members_rank_guard on public.workspace_members; drop function app.guard_member_rank();

create or replace function app.guard_member_rank() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  actor_rank int;
  target_rank int;
begin
  -- service role / migrations, trusted SECURITY DEFINER flows, and acting on yourself (leaving a workspace)
  if (select auth.uid()) is null
     or coalesce(current_setting('app.trusted_membership_write', true), '') = 'on'
     or old.user_id = (select auth.uid())
     -- the workspace itself is being deleted
     or not exists (select 1 from public.workspaces w where w.id = old.workspace_id) then
    return coalesce(new, old);
  end if;
  select r.rank into actor_rank
    from public.workspace_members m join public.roles r on r.key = m.role
   where m.workspace_id = old.workspace_id and m.user_id = (select auth.uid()) and m.status = 'active';
  select rank into target_rank from public.roles where key = old.role;
  if actor_rank is null or target_rank > actor_rank then
    raise exception 'forbidden: cannot change or remove a member ranked above you' using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

revoke all on function app.guard_member_rank() from public, anon;

drop trigger if exists workspace_members_rank_guard on public.workspace_members;
create trigger workspace_members_rank_guard
  before update or delete on public.workspace_members
  for each row execute function app.guard_member_rank();
