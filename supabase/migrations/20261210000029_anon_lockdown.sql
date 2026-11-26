-- 0029 — anonymous and signed-in roles keep only what row-level security needs.
--
-- Why: Supabase's *default privileges* (local stacks and older hosted projects) grant every new table in
-- `public` to anon and authenticated, including TRUNCATE. 0020 assumed they did not. Row-level security
-- already hides the rows, but TRUNCATE ignores row-level security, so the grant is removed rather than relied on.
-- Idempotent: on a project without those default privileges this changes nothing.

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke truncate, references, trigger on all tables in schema public from authenticated;

alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
alter default privileges in schema public revoke truncate, references, trigger on tables from authenticated;

-- PostgreSQL 17 added MAINTAIN (vacuum, analyze, reindex, lock); neither role needs it.
do $$
begin
  if current_setting('server_version_num')::int >= 170000 then
    execute 'revoke maintain on all tables in schema public from authenticated';
    execute 'alter default privileges in schema public revoke maintain on tables from authenticated';
  end if;
end $$;

-- Search and reporting functions are for signed-in people and the server; none is for visitors.
do $$
declare f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.proname in ('search_knowledge', 'search_knowledge_in', 'post_performance', 'content_affected_by_facts')
  loop
    execute format('revoke execute on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated, service_role', f);
  end loop;
end $$;
