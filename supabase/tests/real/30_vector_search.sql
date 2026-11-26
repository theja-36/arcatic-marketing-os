-- Knowledge search with REAL pgvector (not the placeholder db-check uses without it). Changes nothing: ends in ROLLBACK.
--   psql -v ON_ERROR_STOP=1 -f 30_vector_search.sql
begin;
\set a '30000000-0000-4000-8000-00000000000a'
\set b '30000000-0000-4000-8000-00000000000b'
insert into auth.users (id, email) values (:'a', 'vec-a@example.test'), (:'b', 'vec-b@example.test');
create temp table vctx (k text primary key, v uuid) on commit drop;
grant all on vctx to authenticated;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'a', true);
insert into vctx select 'ws', public.create_organization('Vector Org', 'Vector WS', 'vector-check-ws');
with x as (insert into public.brands (workspace_id, name) select v, 'Vector brand' from vctx where k = 'ws' returning id)
insert into vctx select 'brand', id from x;
reset role;

do $$
declare
  ws uuid := (select v from vctx where k = 'ws');
  br uuid := (select v from vctx where k = 'brand');
  src uuid; chunk uuid; i int;
  words text[] := array['espresso grinder settings', 'decaf shipping schedule', 'wholesale invoice terms'];
begin
  insert into public.sources (workspace_id, brand_id, type, title, status) values (ws, br, 'text', 'Vector source', 'ready') returning id into src;
  for i in 1..3 loop
    insert into public.knowledge_chunks (workspace_id, brand_id, source_id, ordinal, content) values (ws, br, src, i, words[i]) returning id into chunk;
    -- one-hot vectors: chunk i points along axis i
    insert into public.embeddings (chunk_id, workspace_id, brand_id, model, embedding)
    select chunk, ws, br, 'check-model', ('[' || string_agg(case when n = i then '1' else '0' end, ',' order by n) || ']')::extensions.vector
    from generate_series(1, 1024) n;
  end loop;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', :'a', true);
do $$
declare
  br uuid := (select v from vctx where k = 'brand');
  -- closest to axis 2, then axis 3, and nothing like axis 1
  q extensions.vector := (select ('[' || string_agg(case n when 2 then '0.9' when 3 then '0.4' else '0' end, ',' order by n) || ']')::extensions.vector from generate_series(1, 1024) n);
  got text[];
begin
  select array_agg(content order by vector_rank) into got from public.search_knowledge(br, '', q, 'check-model', 3);
  assert got = array['decaf shipping schedule', 'wholesale invoice terms', 'espresso grinder settings'], 'vector order was ' || got::text;
  assert (select count(*) from public.search_knowledge(br, '', q, 'another-model', 3)) = 0, 'vectors of another model must not match';
  -- words and vectors are fused: a text-only match for chunk 1 lifts it above chunk 3
  select array_agg(content) into got from public.search_knowledge(br, 'espresso', q, 'check-model', 3);
  assert got[1] = 'espresso grinder settings', 'hybrid search should put the chunk matched by words and vector first, got ' || got::text;
end $$;

select set_config('request.jwt.claim.sub', :'b', true);
do $$
declare
  br uuid := (select v from vctx where k = 'brand');
  q extensions.vector := (select ('[' || string_agg(case n when 2 then '1' else '0' end, ',' order by n) || ']')::extensions.vector from generate_series(1, 1024) n);
begin
  assert (select count(*) from public.search_knowledge(br, 'decaf', q, 'check-model', 3)) = 0, 'a non-member must get nothing';
  raise notice 'VECTOR SEARCH CHECK OK';
end $$;
rollback;
