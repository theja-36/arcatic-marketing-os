-- Provider cost record: one row per billed AI call (tokens and an estimated price; no prompts or outputs).
-- Operator data: it shows what a workspace costs us, so there are no client policies — service role only.
-- Rollback: drop table public.ai_usage;
create table public.ai_usage (
  id                 bigint generated always as identity primary key,
  workspace_id       uuid not null references public.workspaces(id) on delete cascade,
  job_id             uuid,            -- generation_jobs.id when the call belongs to a job; not a foreign key so a record is never lost
  template           text not null,
  model              text not null,
  input_tokens       integer not null default 0 check (input_tokens >= 0),
  output_tokens      integer not null default 0 check (output_tokens >= 0),
  cache_read_tokens  integer not null default 0 check (cache_read_tokens >= 0),
  cache_write_tokens integer not null default 0 check (cache_write_tokens >= 0),
  cost_usd_micros    bigint check (cost_usd_micros >= 0),   -- null: price of this model unknown
  error              text,            -- set when the call was billed but unusable (refusal, cut off, bad output)
  created_at         timestamptz not null default now()
);
create index ai_usage_workspace_time on public.ai_usage (workspace_id, created_at desc);
create index ai_usage_time on public.ai_usage (created_at);
create index ai_usage_job on public.ai_usage (job_id) where job_id is not null;
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;
