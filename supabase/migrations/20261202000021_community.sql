-- 0021 — Community inbox: comments on a brand's posts, drafted replies, saved replies.
--
-- Honest scope: nothing here reads comments from a social network. Comments arrive by hand/import (`source = 'manual'`) until a provider
-- integration exists (`source = 'provider'` is reserved for it). Replies are drafts a person writes; delivery to the network is a separate,
-- provider-dependent step and is recorded as `sent_manually` only when a person says they sent it.
-- Reads use RLS (content.read); every write goes through the API with the service role, which re-checks the caller's permission.

create table public.community_comments (
  id                   uuid primary key default gen_random_uuid(),
  workspace_id         uuid not null references public.workspaces(id) on delete cascade,
  brand_id             uuid not null,
  channel              text not null check (length(channel) between 1 and 40),
  source               text not null default 'manual' check (source in ('manual', 'provider')),
  connected_account_id uuid references public.connected_accounts(id) on delete set null,
  content_item_id      uuid references public.content_items(id) on delete set null,
  post_label           text check (length(post_label) <= 300),
  external_id          text check (length(external_id) <= 200),
  author_name          text not null check (length(author_name) between 1 and 120),
  author_handle        text check (length(author_handle) <= 120),
  body                 text not null check (length(body) between 1 and 4000),
  commented_at         timestamptz not null default now(),
  status               text not null default 'open' check (status in ('open', 'replied', 'ignored')),
  created_by           uuid references public.users(id) on delete set null,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  unique (id, brand_id),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index on public.community_comments (brand_id, status, commented_at desc);
create unique index community_comments_external on public.community_comments (workspace_id, channel, external_id) where external_id is not null;
create trigger community_comments_touch before update on public.community_comments for each row execute function app.touch_updated_at();

create table public.community_replies (
  id                uuid primary key default gen_random_uuid(),
  workspace_id      uuid not null references public.workspaces(id) on delete cascade,
  brand_id          uuid not null,
  comment_id        uuid not null references public.community_comments(id) on delete cascade,
  body              text not null check (length(body) between 1 and 4000),
  status            text not null default 'draft' check (status in ('draft', 'sent_manually')),
  validation_report jsonb,
  created_by        uuid references public.users(id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  foreign key (brand_id, workspace_id) references public.brands(id, workspace_id) on delete cascade
);
create index on public.community_replies (comment_id, created_at desc);
create trigger community_replies_touch before update on public.community_replies for each row execute function app.touch_updated_at();

-- shared by everyone in the workspace (not per brand); 1,000-character cap matches common reply limits
create table public.saved_replies (
  id           uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title        text not null check (length(title) between 1 and 80),
  body         text not null check (length(body) between 1 and 1000),
  created_by   uuid references public.users(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (workspace_id, title)
);
create trigger saved_replies_touch before update on public.saved_replies for each row execute function app.touch_updated_at();

alter table public.community_comments enable row level security;
alter table public.community_replies  enable row level security;
alter table public.saved_replies      enable row level security;

create policy community_comments_select on public.community_comments for select to authenticated using (app.brand_perm(workspace_id, brand_id, 'content.read'));
create policy community_replies_select  on public.community_replies  for select to authenticated using (app.brand_perm(workspace_id, brand_id, 'content.read'));
create policy saved_replies_select      on public.saved_replies      for select to authenticated using (app.has_permission(workspace_id, 'content.read'));

-- hosted projects do not grant automatically (see 0020): be explicit
grant select on public.community_comments, public.community_replies, public.saved_replies to authenticated;
grant select, insert, update, delete on public.community_comments, public.community_replies, public.saved_replies to service_role;
