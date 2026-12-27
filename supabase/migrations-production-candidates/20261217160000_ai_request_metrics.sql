-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Token counts for companion cost measurement.
-- The study question and the assistant answer are not stored here.
-- Do not apply to production until reviewed.
-- Does not change daily limits, prices, or entitlements.

create table if not exists public.ai_request_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  model text not null,
  input_tokens integer not null check (input_tokens >= 0),
  output_tokens integer not null check (output_tokens >= 0),
  cost_micro_usd integer not null check (cost_micro_usd >= 0),
  message_count integer check (message_count is null or message_count >= 0),
  created_at timestamptz not null default now()
);

create index if not exists ai_request_metrics_user_created_idx
  on public.ai_request_metrics (user_id, created_at desc);

alter table public.ai_request_metrics enable row level security;

drop policy if exists "ai_request_metrics_select_own" on public.ai_request_metrics;
create policy "ai_request_metrics_select_own"
  on public.ai_request_metrics for select
  to authenticated
  using (auth.uid() = user_id);

revoke insert, update, delete on public.ai_request_metrics from anon, authenticated;
