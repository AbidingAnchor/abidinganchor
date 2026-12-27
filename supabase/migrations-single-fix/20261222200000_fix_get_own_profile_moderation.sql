-- Fixes a regression introduced by 20261219050000_restrict_moderation_fields.sql.
--
-- get_own_profile() (defined in 20261217170000_profile_column_privacy.sql, BEFORE
-- the moderation table existed) does `to_jsonb(p)` over the profiles row. Once
-- role/is_banned/muted_until/banned_at were moved off profiles into
-- profile_moderation, to_jsonb(p) silently stops including those keys --
-- no error, just missing data. Two live call sites depend on them being there:
--   - src/context/AuthContext.jsx: forces sign-out client-side when a user is banned
--   - src/pages/PrayerWall.jsx (via src/lib/ownProfile.js): blocks posting while
--     banned or muted
-- Both now silently never trigger: a banned/muted user's own client never learns
-- they're banned/muted. This does not weaken RLS or let anyone read someone
-- else's moderation row -- it only restores what a user's own
-- get_own_profile() call returns about themselves, same as before the split.

create or replace function public.get_own_profile()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select (to_jsonb(p) - 'push_token') || jsonb_build_object(
    'role', m.role,
    'is_banned', coalesce(m.is_banned, false),
    'muted_until', m.muted_until,
    'banned_at', m.banned_at
  )
  from public.profiles p
  left join public.profile_moderation m on m.user_id = p.id
  where p.id = auth.uid();
$$;
