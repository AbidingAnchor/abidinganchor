-- Study Studio notebooks. Production-safe version.
--
-- Difference from the staging-only version of this file: this one does NOT
-- bulk-scan and delete rows out of journal_entries. That step turned out to
-- be unnecessary — server/studySync.js already migrates each user's legacy
-- journal_entries row into study_notebooks safely, one user at a time, only
-- when that user opens Study Studio, and only deletes the old row after a
-- confirmed successful write of the new one. A blind bulk delete across every
-- user in one migration run added risk with no benefit over what the app
-- already does.
--
-- Net effect: creates the study_notebooks table and its access rules.
-- Existing journal_entries rows are completely untouched by this migration.
-- Inactive users whose legacy row is never touched by the app simply keep
-- their old journal_entries row until they next open Study Studio (or until
-- a separate, explicitly approved cleanup is run later).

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
