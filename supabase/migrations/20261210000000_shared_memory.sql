create table public.memories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (btrim(kind) <> ''),
  text text not null check (btrim(text) <> ''),
  source text not null check (source in ('user_said', 'inferred')),
  status text not null check (status in ('confirmed', 'proposed', 'dropped')),
  scope text not null check (scope in ('shared', 'private_to_agent')),
  author_agent text not null check (btrim(author_agent) <> ''),
  created_at timestamptz not null default statement_timestamp(),
  updated_at timestamptz not null default statement_timestamp(),
  supersedes uuid references public.memories (id),
  check (status = 'dropped' or
    (source = 'user_said' and status = 'confirmed') or
    (source = 'inferred' and status = 'proposed'))
);

create table public.access_log (
  id bigint generated always as identity primary key,
  accessed_at timestamptz not null default statement_timestamp(),
  agent text not null check (btrim(agent) <> ''),
  operation text not null check (operation in ('read', 'write')),
  memory_id uuid references public.memories (id),
  result_count integer not null check (result_count in (0, 1)),
  check ((result_count = 1) = (memory_id is not null))
);

create index memories_shared_lookup on public.memories (kind, created_at desc, id desc)
  where scope = 'shared' and status = 'confirmed' and source = 'user_said';

alter table public.memories enable row level security;
alter table public.access_log enable row level security;
revoke all on public.memories, public.access_log from anon, authenticated;
grant select on public.memories, public.access_log to anon, authenticated;
create policy "Public reads shared memories" on public.memories for select
  to anon, authenticated using (scope = 'shared');
create policy "Public reads access metadata" on public.access_log for select
  to anon, authenticated using (true);

create function public.apply_memory_change(
  p_agent text,
  p_kind text,
  p_text text,
  p_source text,
  p_scope text,
  p_supersedes uuid default null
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

  insert into public.memories (author_agent, kind, text, source, status, scope, supersedes)
    values (p_agent, p_kind, p_text, p_source,
      case when p_source = 'user_said' then 'confirmed' else 'proposed' end,
      p_scope, p_supersedes)
    returning * into changed;

  insert into public.access_log (agent, operation, memory_id, result_count)
    values (p_agent, 'write', changed.id, 1);
  return changed;
end;
$$;

create function public.read_memory(p_agent text, p_kind text default null)
returns setof public.memories
language plpgsql
set search_path = ''
as $$
declare
  matched public.memories;
begin
  select * into matched from public.memories
    where scope = 'shared' and status = 'confirmed' and source = 'user_said'
      and (p_kind is null or kind = p_kind)
    order by created_at desc, id desc limit 1;

  insert into public.access_log (agent, operation, memory_id, result_count)
    values (p_agent, 'read', matched.id, case when matched.id is null then 0 else 1 end);
  if matched.id is not null then
    return next matched;
  end if;
end;
$$;

revoke execute on function public.apply_memory_change(text, text, text, text, text, uuid)
  from public, anon, authenticated;
revoke execute on function public.read_memory(text, text) from public, anon, authenticated;
grant execute on function public.apply_memory_change(text, text, text, text, text, uuid)
  to service_role;
grant execute on function public.read_memory(text, text) to service_role;

alter publication supabase_realtime add table public.memories, public.access_log;
