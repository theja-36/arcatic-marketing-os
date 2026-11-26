-- Emulates a HOSTED Supabase project: new tables in `public` get NO automatic privileges.
-- (00_supabase_stub.sql keeps the old local default for the main RLS smoke run; this file removes it.)
-- Run after 00_supabase_stub.sql and BEFORE the migrations, only in the grants test.
alter default privileges in schema public revoke all on tables    from anon, authenticated, service_role;
alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;
alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;
