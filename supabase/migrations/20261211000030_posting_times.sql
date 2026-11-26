-- Posting times: the weekly times an account normally posts at, and the queue that fills them.
alter table public.connected_accounts
  add column posting_times jsonb check (posting_times is null or jsonb_typeof(posting_times) = 'object');

-- queued = this post took its time from the queue. Two queued posts never share a time on one
-- account, even when they're added at the same moment. A time picked by hand is not restricted.
alter table public.schedules add column queued boolean not null default false;
create unique index schedules_one_queued_per_slot on public.schedules (connected_account_id, publish_at)
  where queued and status in ('scheduled','publishing');
