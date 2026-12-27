-- Restricts role / is_banned / muted_until / banned_at to a separate table
-- with its own tight RLS, instead of living on profiles (which authenticated
-- can currently read in full via `profiles_select_authenticated`, qual=true,
-- no column restriction -- a pre-existing gap, not introduced by this batch).
--
-- Why a separate table instead of column-level REVOKE on profiles: any
-- column-level REVOKE without a matching GRANT breaks the live app's
-- `supabase.from('profiles').select('*')` call in Home.jsx outright (Postgres
-- rejects SELECT * if the caller lacks grant on ANY referenced column -- this
-- is exactly the bug caught and fixed in profile_column_privacy.sql). Moving
-- these 4 columns off profiles entirely means select('*') simply no longer
-- includes them -- zero risk to the existing app, no column-grant juggling.
--
-- companion_daily_limit / legacy_cosmetics were also reviewed per request:
-- legacy_cosmetics is intentionally cross-user-visible (shown on public
-- profiles via get_visible_profile(), by design) -- left as-is.
-- companion_daily_limit has no legitimate reason for other users to see it,
-- but it's a brand-new column with no live client depending on it yet via
-- select('*') (unlike these 4, which already exist in production today) --
-- left on profiles for now to avoid speculative risk to an unreviewed future
-- client version; flagged as a candidate for the same treatment later.

create table if not exists public.profile_moderation (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text default 'user',
  is_banned boolean not null default false,
  muted_until timestamptz,
  banned_at timestamptz
);

alter table public.profile_moderation enable row level security;

drop policy if exists profile_moderation_select_own on public.profile_moderation;
create policy profile_moderation_select_own on public.profile_moderation
  for select to authenticated using (auth.uid() = user_id);

drop policy if exists profile_moderation_select_admin on public.profile_moderation;
create policy profile_moderation_select_admin on public.profile_moderation
  for select to authenticated using (
    public.is_account_admin() or public.is_abidinganchor_moderator()
  );

revoke all on public.profile_moderation from public, anon, authenticated;
grant select on public.profile_moderation to authenticated; -- RLS restricts which rows
grant all on public.profile_moderation to service_role;

-- Backfill from profiles' current values (copy, not destructive to profiles yet).
insert into public.profile_moderation (user_id, role, is_banned, muted_until, banned_at)
select id, role, is_banned, muted_until, banned_at
from public.profiles
on conflict (user_id) do nothing;

-- Re-point the functions that read/wrote these columns on profiles directly.

create or replace function public.is_abidinganchor_moderator()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles p
    left join public.profile_moderation m on m.user_id = p.id
    where p.id = auth.uid()
      and (
        coalesce(p.is_admin, false)
        or lower(coalesce(m.role::text, '')) in ('founder', 'admin', 'mod')
      )
  );
$$;

create or replace function public.account_is_banned(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_banned from public.profile_moderation where user_id = target), false);
$$;

create or replace function public.account_is_muted(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((
    select muted_until is not null and muted_until > now()
    from public.profile_moderation
    where user_id = target
  ), false);
$$;

create or replace function public.moderate_mute_user(target uuid, until_at timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not (public.is_account_admin() or public.is_abidinganchor_moderator()) then
    raise exception 'Only a moderator can mute an account.';
  end if;
  if target is null or target = auth.uid() then
    raise exception 'Choose another account to mute.';
  end if;
  insert into public.profile_moderation (user_id, muted_until)
  values (target, until_at)
  on conflict (user_id) do update set muted_until = excluded.muted_until;
end;
$$;

create or replace function public.moderate_ban_user(target uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_account_admin() then
    raise exception 'Only an admin can ban an account.';
  end if;
  if target is null or target = auth.uid() then
    raise exception 'Choose another account to ban.';
  end if;
  insert into public.profile_moderation (user_id, is_banned, banned_at)
  values (target, true, now())
  on conflict (user_id) do update set is_banned = true, banned_at = now();
end;
$$;

-- protect_account_privileges(): drop the handling for the 4 columns that no
-- longer live on profiles (everything else unchanged from release_blockers.sql).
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
  if to_jsonb(old) ? 'companion_daily_limit' then
    new.companion_daily_limit := old.companion_daily_limit;
  end if;
  if to_jsonb(old) ? 'legacy_cosmetics' then
    new.legacy_cosmetics := old.legacy_cosmetics;
  end if;

  if to_jsonb(old) ? 'legacy_cosmetics' then
    if coalesce((to_jsonb(old)->>'legacy_cosmetics')::boolean, false) = false then
      new.name_color := old.name_color;
      new.profile_border := old.profile_border;
    end if;
  end if;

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

-- Now that the data is preserved in profile_moderation, drop the 4 columns
-- from profiles. This is what makes select('*') on profiles stop returning
-- them -- no column-grant trickery, just removing the columns themselves.
alter table public.profiles
  drop column if exists role,
  drop column if exists is_banned,
  drop column if exists muted_until,
  drop column if exists banned_at;
