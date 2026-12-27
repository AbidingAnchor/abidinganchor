-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE -- WITH ONE CHANGE.
-- Checked against the real production schema AND the currently-live (main
-- branch) client code on 2026-12-22.
--
-- The column-lockdown part of the original staging file (revoking blanket
-- SELECT on profiles and granting back only a safe column list) has been
-- REMOVED from this production copy. The currently-live app does
-- `supabase.from('profiles').select('*').eq('id', uid)` on the Home page
-- (src/pages/Home.jsx) for every signed-in user on every load. Postgres
-- rejects a `select *` outright if the caller lacks column-level SELECT on
-- any column of the table -- it does not silently filter. Applying that
-- lockdown now would break the Home screen for every current user the
-- moment this migration runs, long before the new app version reaches
-- everyone on Google Play. This is deferred to a FOLLOW-UP migration to be
-- written once the old client's install base has aged out.
--
-- Everything else below is unchanged and safe: it only adds new functions
-- and a new table, and blocks writes to push_token (server-only field the
-- old client never writes to directly).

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
