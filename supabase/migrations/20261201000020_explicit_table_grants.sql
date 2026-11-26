-- 0020 — explicit table privileges for hosted Supabase projects.
--
-- Why: migrations 0001–0014 relied on Supabase's *default privileges* (every new table in `public` was
-- automatically granted to anon/authenticated/service_role). Hosted projects no longer do that, so on a
-- fresh hosted project service_role could not read ~40 tables and `authenticated` lacked the privileges its
-- own RLS policies assume. Row-level security still decides WHICH rows; this migration only restores the
-- table-level privilege RLS needs in order to run at all. Later migrations (0015+) already grant explicitly.
--
-- Principles
--   * service_role: server-only, bypasses RLS — full DML on public tables/sequences (what the default gave).
--   * authenticated: ONLY the commands its existing RLS policies mention (derived from pg_policies, so this
--     can never exceed what a policy already allows). Deliberate lock-downs are never re-opened:
--       no privileges at all  : integration_secrets, billing_events, service_ops   (revoke all, 0012/0015/0018)
--       no table-level SELECT : api_keys, workspace_invites (column grants, 0006), service_requests,
--                               service_deliverables (0018)
--   * anon: nothing (there are no anon policies).
-- Idempotent: re-running changes nothing.

grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;
-- tables created by later migrations also reach service_role without another hand-written grant
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;
alter default privileges in schema public grant usage, select on sequences to service_role;

do $$
declare
  r record;
  deny_all    constant text[] := array['integration_secrets', 'billing_events', 'service_ops'];
  deny_select constant text[] := array['api_keys', 'workspace_invites', 'service_requests', 'service_deliverables'];
begin
  for r in
    select distinct p.tablename::text as t, x.priv
    from pg_policies p
    cross join lateral unnest(
      case when p.cmd = 'ALL' then array['SELECT', 'INSERT', 'UPDATE', 'DELETE'] else array[p.cmd::text] end
    ) as x(priv)
    where p.schemaname = 'public'
      and p.roles && array['authenticated', 'public']::name[]
      and p.tablename::text <> all (deny_all)
      and not (x.priv = 'SELECT' and p.tablename::text = any (deny_select))
  loop
    execute format('grant %s on public.%I to authenticated', r.priv, r.t);
  end loop;
end $$;
