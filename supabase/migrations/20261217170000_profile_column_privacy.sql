-- Profile column privacy. Not applied to production until approved.
-- Apply only after 20261217140000_security_stability.sql. The progress guard in that
-- file must already be installed, and the website and Android builds that call
-- join_fellowship_with_invite must already be the live clients.
-- Public columns stay readable for Fellowship, Friends, public profiles, and Testimony Wall.
-- Private columns stay readable only through get_own_profile() for the signed-in account.
-- push_token is omitted from that function and is server-only.

revoke select on table public.profiles from anon, authenticated;

grant select (
  id,
  full_name,
  display_name,
  username,
  avatar_url,
  bio,
  favorite_verse,
  created_at,
  reading_streak,
  verses_read,
  lessons_completed,
  supporter_tier,
  is_supporter,
  is_founding_member,
  supporter_since,
  name_color,
  profile_border,
  role
) on public.profiles to authenticated;

revoke update (push_token) on public.profiles from anon, authenticated;

create or replace function public.get_own_profile()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select to_jsonb(p) - 'push_token'
  from public.profiles p
  where p.id = auth.uid();
$$;

revoke all on function public.get_own_profile() from public, anon;
grant execute on function public.get_own_profile() to authenticated;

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
    and (
      p.username ilike replace(replace(btrim(p_query), '%', ''), '_', '') || '%'
      or p.display_name ilike replace(replace(btrim(p_query), '%', ''), '_', '') || '%'
    )
  limit 40;
$$;

create or replace function public.count_profiles_active_since(p_day date)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::int
  from public.profiles
  where last_active_date >= p_day;
$$;

revoke all on function public.count_profiles_active_since(date) from public, anon;
grant execute on function public.count_profiles_active_since(date) to authenticated;

revoke all on function public.search_profiles_public(text) from public, anon;
grant execute on function public.search_profiles_public(text) to authenticated;

create table if not exists public.monthly_checkout_claims (
  user_id uuid primary key,
  created_at timestamptz not null default now()
);

alter table public.monthly_checkout_claims enable row level security;
revoke all on table public.monthly_checkout_claims from anon, authenticated;
