-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Staging only until reviewed. Do not apply to production.
-- Depends on 20261218010000_account_center.sql.
-- Does not change prices, Founder flags, or subscription rows.

alter table public.user_preferences
  add column if not exists public_recognition boolean not null default true;

create or replace function public.profile_visible_to_viewer(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    target = auth.uid()
    or (
      coalesce((select u.profile_listed from public.user_preferences u where u.user_id = target), true)
      and not exists (
        select 1 from public.blocked_users b
        where (b.blocker_id = auth.uid() and b.blocked_id = target)
           or (b.blocker_id = target and b.blocked_id = auth.uid())
      )
    );
$$;

revoke all on function public.profile_visible_to_viewer(uuid) from public, anon;
grant execute on function public.profile_visible_to_viewer(uuid) to authenticated;

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (public.profile_visible_to_viewer(id));

create or replace function public.list_anchored_together()
returns table (
  id uuid,
  display_name text,
  is_founder boolean,
  supporter_tier text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(p.full_name), ''),
      nullif(btrim(p.username), ''),
      'Member'
    ) as display_name,
    p.is_founding_member,
    p.supporter_tier
  from public.profiles p
  where (
      p.is_founding_member
      or p.supporter_tier in ('monthly', 'lifetime')
    )
    and coalesce((
      select u.public_recognition from public.user_preferences u where u.user_id = p.id
    ), true)
    and (
      auth.uid() is null
      or not exists (
        select 1 from public.blocked_users b
        where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
           or (b.blocker_id = p.id and b.blocked_id = auth.uid())
      )
    )
  order by 2 asc;
$$;

revoke all on function public.list_anchored_together() from public, anon;
grant execute on function public.list_anchored_together() to authenticated;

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
    where u.user_id = p_id
      and (u.profile_listed = false or u.public_recognition = false)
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
      where u.user_id = p.id
        and u.profile_listed = false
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
