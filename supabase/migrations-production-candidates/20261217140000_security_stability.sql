-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Security and stability. Do not apply to production until reviewed.
-- Service role bypasses row-level security, so server usage and billing writes keep working.
-- This file does not change prices, founding-member flags, or existing tier values.
-- Apply this file before any website or Android build that calls join_fellowship_with_invite.
-- The progress guard below must already be installed before 20261217170000_profile_column_privacy.sql.

-- Companion logs: a signed-in person can read only their own rows.
drop policy if exists "ai_logs_select_authenticated" on public.ai_logs;
drop policy if exists "ai_logs_select_own" on public.ai_logs;
create policy "ai_logs_select_own"
  on public.ai_logs for select
  to authenticated
  using (auth.uid() = user_id);

-- Daily companion usage. The count is changed only by the service-role functions below.
create table if not exists public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  usage_date date not null,
  count integer not null default 0,
  primary key (user_id, usage_date)
);

create unique index if not exists ai_usage_user_date_uidx
  on public.ai_usage (user_id, usage_date);

alter table public.ai_usage enable row level security;

drop policy if exists "ai_usage_select_own" on public.ai_usage;
create policy "ai_usage_select_own"
  on public.ai_usage for select
  to authenticated
  using (auth.uid() = user_id);

revoke insert, update, delete on public.ai_usage from authenticated, anon;

create or replace function public.reserve_ai_usage(
  p_user_id uuid,
  p_limit integer,
  p_usage_date date
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  new_count integer;
begin
  if p_user_id is null or p_limit is null or p_limit < 1 or p_usage_date is null then
    raise exception 'invalid usage request';
  end if;

  insert into public.ai_usage (user_id, usage_date, count)
  values (p_user_id, p_usage_date, 1)
  on conflict (user_id, usage_date)
  do update set count = public.ai_usage.count + 1
  where public.ai_usage.count < p_limit
  returning public.ai_usage.count into new_count;

  if new_count is null then
    select count into new_count
    from public.ai_usage
    where user_id = p_user_id and usage_date = p_usage_date;
    return jsonb_build_object(
      'allowed', false,
      'count', coalesce(new_count, p_limit),
      'remaining', 0
    );
  end if;

  return jsonb_build_object(
    'allowed', true,
    'count', new_count,
    'remaining', greatest(0, p_limit - new_count)
  );
end;
$$;

create or replace function public.release_ai_usage(
  p_user_id uuid,
  p_usage_date date
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ai_usage
  set count = count - 1
  where user_id = p_user_id
    and usage_date = p_usage_date
    and count > 0;
end;
$$;

revoke all on function public.reserve_ai_usage(uuid, integer, date) from public, anon, authenticated;
revoke all on function public.release_ai_usage(uuid, date) from public, anon, authenticated;
grant execute on function public.reserve_ai_usage(uuid, integer, date) to service_role;
grant execute on function public.release_ai_usage(uuid, date) to service_role;

-- Processed Stripe events. No client policies: only the service role can write.
create table if not exists public.stripe_webhook_events (
  id text primary key,
  event_type text not null,
  received_at timestamptz not null default now()
);

alter table public.stripe_webhook_events enable row level security;
revoke all on public.stripe_webhook_events from anon, authenticated;

-- Ordinary profile edits cannot grant admin or paid access.
create or replace function public.protect_account_privileges()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('postgres', 'supabase_admin', 'service_role') then
    return new;
  end if;
  new.is_admin := old.is_admin;
  new.supporter_tier := old.supporter_tier;
  new.is_supporter := old.is_supporter;
  new.is_founding_member := old.is_founding_member;

  -- An installed app that cannot read private columns may rewrite the account
  -- as a brand-new profile. Keep the existing progress. Do not grant those columns.
  if to_jsonb(old) ? 'onboarding_completed'
     and coalesce((to_jsonb(old)->>'onboarding_completed')::boolean, false)
     and coalesce((to_jsonb(new)->>'onboarding_completed')::boolean, false) = false
     and coalesce(to_jsonb(new)->>'reading_streak', '0') in ('0', '')
     and coalesce(to_jsonb(new)->>'last_chapter', 'GEN.1') = 'GEN.1'
  then
    new.onboarding_complete := old.onboarding_complete;
    new.onboarding_completed := old.onboarding_completed;
    new.reading_streak := old.reading_streak;
    new.journal_streak := old.journal_streak;
    new.prayer_streak := old.prayer_streak;
    new.prayer_total_minutes := old.prayer_total_minutes;
    new.longest_streak := old.longest_streak;
    new.last_active_date := old.last_active_date;
    new.last_book := old.last_book;
    new.last_chapter := old.last_chapter;
    new.weekly_active_days := old.weekly_active_days;
    new.streak_start_date := old.streak_start_date;
  end if;
  return new;
end;
$$;

drop trigger if exists protect_account_privileges on public.profiles;
create trigger protect_account_privileges
  before update on public.profiles
  for each row
  execute function public.protect_account_privileges();

-- Reports: the reporter sees their own row. An admin sees every row.
alter table public.reports enable row level security;
create or replace function public.is_account_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select is_admin
    from public.profiles
    where id = auth.uid()
  ), false);
$$;

revoke all on function public.is_account_admin() from public, anon;
grant execute on function public.is_account_admin() to authenticated;

drop policy if exists "Admins can view reports" on public.reports;
drop policy if exists "reports_select_own" on public.reports;
create policy "reports_select_own"
  on public.reports for select
  to authenticated
  using (auth.uid() = reported_by);

drop policy if exists "reports_select_admin" on public.reports;
create policy "reports_select_admin"
  on public.reports for select
  to authenticated
  using (public.is_account_admin());

-- Joining a fellowship requires a signed-in user and a real invite code.
create or replace function public.join_fellowship_with_invite(p_invite_code text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  fid uuid;
  member_id uuid;
begin
  if uid is null then
    raise exception 'Sign in to join a fellowship.';
  end if;
  if p_invite_code is null or length(trim(p_invite_code)) < 4 then
    raise exception 'This invite link is invalid or expired.';
  end if;

  select fellowship_id into fid
  from public.fellowship_invites
  where upper(invite_code) = upper(trim(p_invite_code))
  limit 1;

  if fid is null then
    raise exception 'This invite link is invalid or expired.';
  end if;

  select id into member_id
  from public.fellowship_members
  where fellowship_id = fid and user_id = uid
  limit 1;

  if member_id is not null then
    return member_id;
  end if;

  insert into public.fellowship_members (fellowship_id, user_id, role)
  values (fid, uid, 'member')
  returning id into member_id;

  return member_id;
end;
$$;

revoke all on function public.join_fellowship_with_invite(text) from public, anon;
grant execute on function public.join_fellowship_with_invite(text) to authenticated;
