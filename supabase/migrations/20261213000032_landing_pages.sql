-- Landing pages a visitor can open (182). One row per landing-page draft: the address stays the same,
-- and `snapshot` holds exactly what was approved when it was published, so later edits never appear
-- until someone publishes them. Visitors reach it only through the API (service role).
-- Rollback: drop trigger content_items_landing_page_down on public.content_items;
--           drop function app.landing_page_down(); drop table public.landing_pages;
create table public.landing_pages (
  id              uuid primary key default gen_random_uuid(),
  workspace_id    uuid not null,
  brand_id        uuid not null,
  content_item_id uuid not null unique,
  slug            text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{6,88}$'),
  version         int not null check (version > 0),
  snapshot        jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  live            boolean not null default true,
  published_by    uuid references public.users(id) on delete set null,
  published_at    timestamptz not null default now(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade,
  foreign key (content_item_id, workspace_id) references public.content_items(id, workspace_id) on delete cascade
);
create index landing_pages_brand on public.landing_pages (brand_id);
create trigger landing_pages_touch before update on public.landing_pages
  for each row execute function app.touch_updated_at();

-- archiving a draft takes its page down, and bringing the draft back doesn't put it online again
create function app.landing_page_down() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.landing_pages set live = false where content_item_id = new.id and live;
  return new;
end $$;
revoke all on function app.landing_page_down() from public;
create trigger content_items_landing_page_down after update of status on public.content_items
  for each row when (new.status = 'archived') execute function app.landing_page_down();

alter table public.landing_pages enable row level security;
create policy landing_pages_select on public.landing_pages for select to authenticated
  using (app.can(workspace_id, brand_id, 'content.read'));

-- written by the API after its own permission check; hosted projects don't grant automatically (see 0020)
revoke all on public.landing_pages from anon, authenticated;
grant select on public.landing_pages to authenticated;
grant select, insert, update, delete on public.landing_pages to service_role;
