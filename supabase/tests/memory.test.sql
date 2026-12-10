begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(18);

select ok(has_table_privilege('anon', 'public.memories', 'select'), 'anon can read memories');
select ok(not has_table_privilege('anon', 'public.memories', 'insert, update, delete'), 'anon cannot modify memories');
select ok(not has_table_privilege('anon', 'public.access_log', 'insert, update, delete'), 'anon cannot modify logs');
select ok(not has_function_privilege('anon', 'public.read_memory(text,text)', 'execute'), 'anon cannot invoke audited reads');
select ok(not has_function_privilege('anon', 'public.apply_memory_change(text,text,text,text,text,uuid)', 'execute'), 'anon cannot invoke writes');

select is((public.apply_memory_change('Muse-test', 'test', 'Private', 'user_said', 'private_to_agent')).status, 'confirmed', 'user statements are confirmed');
select is((public.apply_memory_change('Muse-test', 'test', 'Inference', 'inferred', 'shared')).status, 'proposed', 'inferences are proposed');
select is((select count(*) from public.read_memory('Duet-test', 'test')), 0::bigint, 'read excludes private and proposed memories');
select is((select result_count from public.access_log where agent = 'Duet-test'), 0, 'read miss is logged');

set local role anon;
select is((select count(*) from public.memories where kind = 'test'), 1::bigint, 'public RLS hides private memories');
select is((select count(*) from public.access_log where agent = 'Muse-test'), 2::bigint, 'public feed exposes audit metadata');
reset role;

select throws_ok(
  $$select public.apply_memory_change('owner', 'test', ' ', 'user_said', 'shared',
      (select id from public.memories where kind = 'test' and status = 'proposed'))$$,
  '23514', null, 'invalid replacement rolls back the drop and the log');
select is((select count(*) from public.memories where kind = 'test' and status = 'proposed'), 1::bigint, 'original remains proposed');
select is((select count(*) from public.access_log where agent = 'owner'), 0::bigint, 'failed change left no log');

create temporary table adoption as
  select m.* from public.apply_memory_change('owner', 'test', 'Adopted', 'user_said', 'shared',
      (select id from public.memories where kind = 'test' and status = 'proposed')) as m;
select is((select status from public.memories where id = (select supersedes from adoption)), 'dropped', 'adoption drops the old row');
select is((select id from public.read_memory('Duet-test', 'test')), (select id from adoption), 'read returns the new record');
select is((select memory_id from public.access_log where agent = 'Duet-test' order by id desc limit 1),
  (select id from adoption), 'read audit identifies the returned record');
select is((select count(*) from pg_publication_tables where pubname = 'supabase_realtime'
    and schemaname = 'public' and tablename in ('memories', 'access_log')), 2::bigint, 'both tables publish Realtime changes');

select * from finish();
rollback;
