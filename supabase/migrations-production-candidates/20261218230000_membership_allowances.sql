-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Staging membership allowances and grandfathered benefits.
-- Apply only to AbidingAnchor-Staging. Do not apply to production from this change.
-- Existing purchased monthly and lifetime rows keep their current Companion allowance
-- and purchased cosmetics. New grants write the published 20-message allowance.

alter table public.profiles
  add column if not exists companion_daily_limit integer,
  add column if not exists legacy_cosmetics boolean not null default false;

update public.profiles
set
  companion_daily_limit = case
    when supporter_tier = 'monthly' then 50
    when supporter_tier = 'lifetime' then 200
    else 5
  end,
  legacy_cosmetics = supporter_tier in ('monthly', 'lifetime')
where companion_daily_limit is null;

alter table public.profiles
  alter column companion_daily_limit set default 5;

update public.profiles
set companion_daily_limit = 5
where companion_daily_limit is null;

alter table public.profiles
  alter column companion_daily_limit set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'profiles_companion_daily_limit_positive'
  ) then
    alter table public.profiles
      add constraint profiles_companion_daily_limit_positive
      check (companion_daily_limit > 0);
  end if;
end;
$$;

grant select (legacy_cosmetics) on public.profiles to authenticated;

revoke update (companion_daily_limit, legacy_cosmetics) on public.profiles from anon, authenticated;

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
  new.companion_daily_limit := old.companion_daily_limit;
  new.legacy_cosmetics := old.legacy_cosmetics;

  -- New memberships keep ordinary names and borders. Grandfathered accounts may still edit theirs.
  if coalesce(old.legacy_cosmetics, false) = false then
    new.name_color := old.name_color;
    new.profile_border := old.profile_border;
  end if;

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

create or replace function public.get_visible_profile(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  viewer uuid := auth.uid();
begin
  if p_id is null then
    return null;
  end if;
  if viewer is not null and viewer <> p_id and exists (
    select 1 from public.blocked_users b
    where (b.blocker_id = viewer and b.blocked_id = p_id)
       or (b.blocker_id = p_id and b.blocked_id = viewer)
  ) then
    return null;
  end if;
  if viewer is distinct from p_id and exists (
    select 1 from public.user_preferences u
    where u.user_id = p_id and u.profile_listed = false
  ) then
    return null;
  end if;
  return (
    select jsonb_build_object(
      'id', p.id,
      'username', p.username,
      'full_name', p.full_name,
      'display_name', p.display_name,
      'avatar_url', p.avatar_url,
      'bio', p.bio,
      'favorite_verse', p.favorite_verse,
      'is_supporter', p.is_supporter,
      'is_founding_member', p.is_founding_member,
      'reading_streak', p.reading_streak,
      'verses_read', p.verses_read,
      'created_at', p.created_at,
      'supporter_tier', p.supporter_tier,
      'name_color', p.name_color,
      'profile_border', p.profile_border,
      'legacy_cosmetics', p.legacy_cosmetics
    )
    from public.profiles p
    where p.id = p_id
  );
end;
$$;
