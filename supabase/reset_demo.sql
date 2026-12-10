begin;

lock table public.memories, public.access_log in share row exclusive mode;

do $$
begin
  if exists (
    select 1 from public.memories
    where kind = 'demo-writing'
      and not (
        scope = 'shared'
        and (
          (author_agent = 'Muse' and source = 'user_said'
            and text = 'For the fictional Moonberry project, use a warm, playful tone.')
          or (author_agent = 'Muse' and source = 'inferred'
            and text = 'Moonberry might prefer shorter paragraphs.')
          or (author_agent = 'owner' and source = 'user_said'
            and text = 'For the fictional Moonberry project, use a short, direct tone. (owner verification only)')
          or (author_agent = 'Muse' and source = 'user_said' and text = '가상의 문베리 프로젝트에는 따뜻하고 장난스러운 말투를 써 줘.')
          or (author_agent = 'Muse' and source = 'inferred' and text = '문베리는 짧은 문단을 더 좋아할 수도 있다.')
        )
      )
  ) then
    raise exception 'Unexpected demo-writing memory; refusing to reset demo data';
  end if;
end;
$$;

delete from public.access_log
  using public.memories as memory
  where access_log.memory_id = memory.id
    and (memory.kind like 'smoke-%' or memory.kind = 'demo-writing');

delete from public.memories where kind like 'smoke-%' or kind = 'demo-writing';

insert into public.memories (kind, text, source, status, scope, author_agent)
values
  ('demo-writing', '가상의 문베리 프로젝트에는 따뜻하고 장난스러운 말투를 써 줘.',
    'user_said', 'confirmed', 'shared', 'Muse'),
  ('demo-writing', '문베리는 짧은 문단을 더 좋아할 수도 있다.',
    'inferred', 'proposed', 'shared', 'Muse');

commit;
