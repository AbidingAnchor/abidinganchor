-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema on 2026-12-22: user_preferences,
-- blocked_users, feedback_messages, and account_deletion_requests are all
-- genuinely missing in production. Purely additive, no conflicts.
--
-- Account center. Not applied to production until reviewed.
-- Does not change prices, Founder flags, or existing subscription rows.
-- Apply after 20261217170000_profile_column_privacy.sql.

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  font_scale numeric not null default 1 check (font_scale >= 0.9 and font_scale <= 1.3),
  reduce_motion boolean not null default false,
  reading_appearance text not null default 'auto' check (reading_appearance in ('auto', 'light', 'dark')),
  bible_font_size integer not null default 18 check (bible_font_size between 14 and 32),
  profile_listed boolean not null default true,
  reading_reminder_enabled boolean not null default false,
  reading_reminder_time text not null default '08:00',
  prayer_reminder_enabled boolean not null default false,
  prayer_reminder_time text not null default '20:00',
  updated_at timestamptz not null default now()
);

alter table public.user_preferences enable row level security;
drop policy if exists user_preferences_own on public.user_preferences;
create policy user_preferences_own
  on public.user_preferences
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
grant select, insert, update, delete on public.user_preferences to authenticated;
revoke all on public.user_preferences from anon;

create table if not exists public.blocked_users (
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.blocked_users enable row level security;
drop policy if exists blocked_users_own on public.blocked_users;
create policy blocked_users_own
  on public.blocked_users
  for all
  to authenticated
  using (blocker_id = auth.uid())
  with check (blocker_id = auth.uid());
grant select, insert, delete on public.blocked_users to authenticated;
revoke all on public.blocked_users from anon;

create table if not exists public.feedback_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  kind text not null check (kind in ('bug', 'suggestion', 'praise', 'other')),
  message text not null check (char_length(message) between 1 and 500),
  created_at timestamptz not null default now()
);

alter table public.feedback_messages enable row level security;
drop policy if exists feedback_messages_own on public.feedback_messages;
create policy feedback_messages_own
  on public.feedback_messages
  for select
  to authenticated
  using (user_id = auth.uid());
drop policy if exists feedback_messages_insert_own on public.feedback_messages;
create policy feedback_messages_insert_own
  on public.feedback_messages
  for insert
  to authenticated
  with check (user_id = auth.uid());
grant select, insert on public.feedback_messages to authenticated;
revoke all on public.feedback_messages from anon;

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  note text,
  created_at timestamptz not null default now()
);

alter table public.account_deletion_requests enable row level security;
revoke all on public.account_deletion_requests from anon, authenticated;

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
      'supporter_tier', p.supporter_tier
    )
    from public.profiles p
    where p.id = p_id
  );
end;
$$;

revoke all on function public.get_visible_profile(uuid) from public, anon;
grant execute on function public.get_visible_profile(uuid) to authenticated;

create or replace function public.search_profiles_public(p_query text)
returns table (
  id uuid,
  full_name text,
  display_name text,
  username text,
  avatar_url text,
  reading_streak integer
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.full_name, p.display_name, p.username, p.avatar_url, p.reading_streak
  from public.profiles p
  where length(btrim(coalesce(p_query, ''))) >= 2
    and position('@' in p_query) = 0
    and not exists (
      select 1 from public.user_preferences u
      where u.user_id = p.id and u.profile_listed = false
    )
    and (
      auth.uid() is null
      or not exists (
        select 1 from public.blocked_users b
        where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = auth.uid())
      )
    )
    and (
      p.username ilike replace(replace(btrim(p_query), '%', ''), '_', '') || '%'
      or p.display_name ilike replace(replace(btrim(p_query), '%', ''), '_', '') || '%'
    )
  limit 40;
$$;
