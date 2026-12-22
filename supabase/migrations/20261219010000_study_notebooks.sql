-- Staging only. Do not apply to production.
-- Study Studio notebooks leave journal_entries. Genuine reflections stay in place.

create table if not exists public.study_notebooks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  document jsonb not null default '{"notebooks":[],"plans":[],"opened":{},"history":[]}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.study_notebooks enable row level security;

drop policy if exists study_notebooks_select_own on public.study_notebooks;
create policy study_notebooks_select_own on public.study_notebooks
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists study_notebooks_insert_own on public.study_notebooks;
create policy study_notebooks_insert_own on public.study_notebooks
  for insert to authenticated with check (auth.uid() = user_id);

drop policy if exists study_notebooks_update_own on public.study_notebooks;
create policy study_notebooks_update_own on public.study_notebooks
  for update to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists study_notebooks_delete_own on public.study_notebooks;
create policy study_notebooks_delete_own on public.study_notebooks
  for delete to authenticated using (auth.uid() = user_id);

revoke all on public.study_notebooks from public, anon;
grant select, insert, update, delete on public.study_notebooks to authenticated;

do $$
declare
  rec record;
  parsed jsonb;
begin
  for rec in
    select id, user_id, content, created_at
    from public.journal_entries
    where entry_type = 'study_library'
       or verse_reference = 'Study Studio'
       or (
         content like '{%'
         and content like '%"notebooks"%'
       )
    order by created_at desc nulls last
  loop
    begin
      parsed := rec.content::jsonb;
    exception when others then
      parsed := null;
    end;
    if parsed is null or jsonb_typeof(parsed) <> 'object' or parsed -> 'notebooks' is null then
      continue;
    end if;
    insert into public.study_notebooks (user_id, document, updated_at)
    values (rec.user_id, parsed, coalesce(rec.created_at, now()))
    on conflict (user_id) do update
      set document = case
        when public.study_notebooks.document = '{"notebooks":[],"plans":[],"opened":{},"history":[]}'::jsonb
          then excluded.document
        else public.study_notebooks.document
      end,
      updated_at = greatest(public.study_notebooks.updated_at, excluded.updated_at);
    delete from public.journal_entries
    where id = rec.id
      and exists (
        select 1 from public.study_notebooks s
        where s.user_id = rec.user_id
          and s.document -> 'notebooks' is not null
      );
  end loop;
end $$;
