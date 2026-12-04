-- Arcatic Marketing OS — 0036 daily business brief
-- One row per brand per day: what is scheduled, what needs the owner, what is coming. Built from the
-- product's own data (no model needed), by the nightly schedule or on demand. Written only by the API
-- and the worker (service role); members read it through RLS.

create table public.daily_briefs (
  id            uuid primary key default gen_random_uuid(),
  workspace_id  uuid not null,
  brand_id      uuid not null,
  brief_date    date not null,
  headline      text not null check (length(headline) between 1 and 300),
  sections      jsonb not null default '[]'::jsonb,
  stats         jsonb not null default '{}'::jsonb,
  source        text not null default 'schedule' check (source in ('schedule','user')),
  generated_by  uuid references public.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (brand_id, brief_date),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index on public.daily_briefs (brand_id, brief_date desc);
create trigger daily_briefs_touch before update on public.daily_briefs for each row execute function app.touch_updated_at();

-- who gets it and how; defaults: on, in-app only
create table public.brief_settings (
  brand_id      uuid primary key,
  workspace_id  uuid not null,
  enabled       boolean not null default true,
  send_email    boolean not null default false,
  updated_by    uuid references public.users(id) on delete set null,
  updated_at    timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);

alter table public.daily_briefs enable row level security;
alter table public.brief_settings enable row level security;
create policy daily_briefs_select on public.daily_briefs for select to authenticated using (app.brand_perm(workspace_id, brand_id, 'analytics.read'));
create policy brief_settings_select on public.brief_settings for select to authenticated using (app.brand_perm(workspace_id, brand_id, 'analytics.read'));
grant select on public.daily_briefs, public.brief_settings to authenticated;
grant all on public.daily_briefs, public.brief_settings to service_role;
