-- Account and workspace deletion (audit D-05). A request waits out a grace period, then the maintenance
-- job removes the files and rows. The record outlives the workspace, so it has no foreign key to it.
-- Written and read only by the API (after its own permission check) and the worker.
-- Rollback: drop table public.deletion_requests;
create table public.deletion_requests (
  id             uuid primary key default gen_random_uuid(),
  workspace_id   uuid not null,
  requested_by   uuid,
  requested_at   timestamptz not null default now(),
  purge_after    timestamptz not null,
  cancelled_at   timestamptz,
  cancelled_by   uuid,
  purge_started_at timestamptz,            -- set by the worker; cancelling is refused from then on
  purged_at      timestamptz,
  last_error     text
);
create unique index deletion_requests_one_open on public.deletion_requests (workspace_id) where cancelled_at is null and purged_at is null;
create index deletion_requests_due on public.deletion_requests (purge_after) where cancelled_at is null and purged_at is null;
alter table public.deletion_requests enable row level security;
revoke all on public.deletion_requests from anon, authenticated;
grant select, insert, update, delete on public.deletion_requests to service_role;
