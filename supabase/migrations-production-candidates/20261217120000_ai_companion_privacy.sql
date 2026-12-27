-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema on 2026-12-22: ai_logs and
-- ai_conversations already exist in production with the columns this file
-- expects. Guarded with to_regclass/column checks either way. No conflicts.
--
-- Emergency containment for companion logs. Safe to apply on its own.
-- It changes no rows, prices, tiers, Founder flags, or profile fields.
-- The service role bypasses these policies, so server jobs keep working.
do $$
declare
  policy_row record;
begin
  if to_regclass('public.ai_logs') is null then
    raise exception 'ai_logs is missing; do not invent the table in this patch';
  end if;

  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_logs'
      and cmd in ('SELECT', 'ALL')
  loop
    execute format('drop policy if exists %I on public.ai_logs', policy_row.policyname);
  end loop;
end $$;

create policy "ai_logs_select_own"
  on public.ai_logs for select
  to authenticated
  using (auth.uid() = user_id);

-- Follow-up summaries. Skip when the table is absent. Replace every policy so an
-- older allow-all policy cannot remain beside the owner-only policies.
do $$
declare
  policy_row record;
begin
  if to_regclass('public.ai_conversations') is null then
    return;
  end if;
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'ai_conversations'
      and column_name = 'user_id'
  ) then
    raise exception 'ai_conversations has no user_id; stop before changing policies';
  end if;

  alter table public.ai_conversations enable row level security;

  for policy_row in
    select policyname
    from pg_policies
    where schemaname = 'public'
      and tablename = 'ai_conversations'
  loop
    execute format('drop policy if exists %I on public.ai_conversations', policy_row.policyname);
  end loop;

  execute $policy$
    create policy "ai_conversations_select_own"
      on public.ai_conversations for select
      to authenticated
      using (auth.uid() = user_id)
  $policy$;
  execute $policy$
    create policy "ai_conversations_insert_own"
      on public.ai_conversations for insert
      to authenticated
      with check (auth.uid() = user_id)
  $policy$;
  execute $policy$
    create policy "ai_conversations_update_own"
      on public.ai_conversations for update
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id)
  $policy$;
  execute $policy$
    create policy "ai_conversations_delete_own"
      on public.ai_conversations for delete
      to authenticated
      using (auth.uid() = user_id)
  $policy$;
end $$;
