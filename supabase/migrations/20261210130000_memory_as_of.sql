alter table public.memories add column as_of date;

drop function public.apply_memory_change(text, text, text, text, text, uuid);

create function public.apply_memory_change(
  p_agent text,
  p_kind text,
  p_text text,
  p_source text,
  p_scope text,
  p_supersedes uuid default null,
  p_as_of date default null
)
returns public.memories
language plpgsql
set search_path = ''
as $$
declare
  changed public.memories;
begin
  if p_supersedes is not null then
    if p_source is distinct from 'user_said' then
      raise exception 'A correction or adoption must be user_said' using errcode = '22023';
    end if;

    update public.memories
      set status = 'dropped', updated_at = statement_timestamp()
      where id = p_supersedes and scope = p_scope and status <> 'dropped';
    if not found then
      raise exception 'Memory to edit is not active or does not exist' using errcode = '22023';
    end if;
  end if;

  insert into public.memories (author_agent, kind, text, source, status, scope, supersedes, as_of)
    values (p_agent, p_kind, p_text, p_source,
      case when p_source = 'user_said' then 'confirmed' else 'proposed' end,
      p_scope, p_supersedes, p_as_of)
    returning * into changed;

  insert into public.access_log (agent, operation, memory_id, result_count)
    values (p_agent, 'write', changed.id, 1);
  return changed;
end;
$$;

revoke execute on function public.apply_memory_change(text, text, text, text, text, uuid, date)
  from public, anon, authenticated;
grant execute on function public.apply_memory_change(text, text, text, text, text, uuid, date)
  to service_role;
