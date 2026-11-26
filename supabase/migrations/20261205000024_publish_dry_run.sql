-- Publishing dry run (PUBLISH_MODE=dry_run): the target passed its checks and was deliberately not sent.
-- Rollback: set rows with status 'dry_run' to 'cancelled' in both tables, then restore the previous checks.
alter table public.schedules drop constraint schedules_status_check;
alter table public.schedules
  add constraint schedules_status_check check (status in ('scheduled','publishing','published','failed','cancelled','missed','dry_run'));
alter table public.publishing_jobs drop constraint publishing_jobs_status_check;
alter table public.publishing_jobs
  add constraint publishing_jobs_status_check check (status in ('queued','validating','publishing','published','failed','cancelled','deleted','dry_run'));
