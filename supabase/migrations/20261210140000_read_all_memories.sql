alter table public.access_log drop constraint access_log_result_count_check;
alter table public.access_log add constraint access_log_result_count_check check (result_count >= 0);

drop function public.read_memory(text, text);

create function public.read_memory(p_agent text, p_kind text default null)
returns setof public.memories
language plpgsql
set search_path = ''
as $$
declare
  matched public.memories[];
begin
  select coalesce(array_agg(m order by m.status = 'confirmed' desc, m.created_at desc, m.id desc), '{}')
    into matched
    from public.memories m
    where m.scope = 'shared' and m.status <> 'dropped'
      and (p_kind is null or m.kind = p_kind);

  insert into public.access_log (agent, operation, memory_id, result_count)
    values (p_agent, 'read',
      case when cardinality(matched) = 1 then matched[1].id end,
      cardinality(matched));
  return query select * from unnest(matched);
end;
$$;

revoke execute on function public.read_memory(text, text) from public, anon, authenticated;
grant execute on function public.read_memory(text, text) to service_role;
