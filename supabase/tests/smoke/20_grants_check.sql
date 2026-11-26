-- Privilege assertions for migration 0020. Run as superuser AFTER the migrations.
--   psql -v ON_ERROR_STOP=1 -f 20_grants_check.sql
do $$
declare
  bad int; msg text;
  deny_all    text[] := array['integration_secrets', 'billing_events', 'service_ops'];
  deny_select text[] := array['api_keys', 'workspace_invites', 'service_requests', 'service_deliverables'];
begin
  -- 1. service_role can run DML on every public table and read every view
  select count(*), string_agg(c.relname, ',') into bad, msg
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v')
    and not (has_table_privilege('service_role', c.oid, 'select')
         and (c.relkind = 'v' or (has_table_privilege('service_role', c.oid, 'insert')
                               and has_table_privilege('service_role', c.oid, 'update')
                               and has_table_privilege('service_role', c.oid, 'delete'))));
  if bad > 0 then raise exception 'service_role lacks privileges on: %', msg; end if;

  -- 2. every command an authenticated RLS policy mentions has its table privilege (except deliberate lock-downs)
  select count(*), string_agg(distinct t, ',') into bad, msg from (
    select p.tablename::text as t, x.priv
    from pg_policies p
    cross join lateral unnest(case when p.cmd = 'ALL' then array['SELECT','INSERT','UPDATE','DELETE'] else array[p.cmd::text] end) as x(priv)
    where p.schemaname = 'public' and p.roles && array['authenticated','public']::name[]
      and p.tablename::text <> all (deny_all)
      and not (x.priv = 'SELECT' and p.tablename::text = any (deny_select))
  ) q where not has_table_privilege('authenticated', format('public.%I', t), priv);
  if bad > 0 then raise exception 'authenticated missing policy-implied privileges on: %', msg; end if;

  -- 3. deliberate lock-downs stay closed
  select count(*), string_agg(t, ',') into bad, msg from unnest(deny_all) t
  where has_table_privilege('authenticated', 'public.' || t, 'select,insert,update,delete')
     or has_table_privilege('authenticated', 'public.' || t, 'select')
     or has_table_privilege('authenticated', 'public.' || t, 'insert')
     or has_table_privilege('authenticated', 'public.' || t, 'update')
     or has_table_privilege('authenticated', 'public.' || t, 'delete');
  if bad > 0 then raise exception 'authenticated can touch locked tables: %', msg; end if;
  select count(*), string_agg(t, ',') into bad, msg from unnest(deny_select) t
  where has_table_privilege('authenticated', 'public.' || t, 'select');
  if bad > 0 then raise exception 'authenticated has table-level SELECT on: %', msg; end if;

  -- 4. anon holds no table privilege anywhere in public
  select count(*), string_agg(c.relname, ',') into bad, msg
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind in ('r', 'v')
    and (has_table_privilege('anon', c.oid, 'select') or has_table_privilege('anon', c.oid, 'insert')
      or has_table_privilege('anon', c.oid, 'update') or has_table_privilege('anon', c.oid, 'delete'));
  if bad > 0 then raise exception 'anon has table privileges on: %', msg; end if;

  -- 5. TRUNCATE ignores row-level security, so neither client role may hold it; visitors run no public function
  select count(*), string_agg(c.relname, ',') into bad, msg
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r'
    and (has_table_privilege('anon', c.oid, 'truncate') or has_table_privilege('authenticated', c.oid, 'truncate'));
  if bad > 0 then raise exception 'a client role can truncate: %', msg; end if;
  select count(*), string_agg(p.proname, ',') into bad, msg from pg_proc p
  where p.pronamespace = 'public'::regnamespace and p.prorettype <> 'trigger'::regtype
    and p.proname in ('search_knowledge', 'search_knowledge_in', 'post_performance', 'content_affected_by_facts')
    and has_function_privilege('anon', p.oid, 'execute');
  if bad > 0 then raise exception 'anon can run: %', msg; end if;

  raise notice 'GRANTS CHECK OK';
end $$;
