-- Reference images a campaign's drafts should look at (up to 4, checked by the API).
-- Rollback: alter table public.campaigns drop column reference_media_ids;
alter table public.campaigns add column reference_media_ids uuid[] not null default array[]::uuid[];
