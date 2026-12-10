alter table public.access_log drop constraint access_log_operation_check;
alter table public.access_log add constraint access_log_operation_check
  check (operation in ('read', 'write', 'delete'));

create function public.drop_memory(p_agent text, p_memory_id uuid)
returns public.memories
language plpgsql
set search_path = ''
as $$
declare
  changed public.memories;
begin
  update public.memories
    set status = 'dropped', updated_at = statement_timestamp()
    where id = p_memory_id and scope = 'shared' and status <> 'dropped'
    returning * into changed;
  if changed.id is null then
    raise exception 'Memory to delete is not active or does not exist' using errcode = '22023';
  end if;

  insert into public.access_log (agent, operation, memory_id, result_count)
    values (p_agent, 'delete', changed.id, 1);
  return changed;
end;
$$;

revoke execute on function public.drop_memory(text, uuid) from public, anon, authenticated;
grant execute on function public.drop_memory(text, uuid) to service_role;
