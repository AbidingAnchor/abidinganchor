-- Run this right after applying the production migration batch.
-- All read-only. Compares against what the pre-migration snapshot
-- (production_schema_snapshot.json) recorded.

-- 1. Every existing user's row count is unchanged (no data loss).
select 'profiles' as table_name, count(*) from public.profiles
union all select 'journal_entries', count(*) from public.journal_entries
union all select 'fellowships', count(*) from public.fellowships
union all select 'fellowship_members', count(*) from public.fellowship_members
union all select 'reports', count(*) from public.reports
union all select 'testimonies', count(*) from public.testimonies
union all select 'prayer_wall', count(*) from public.prayer_wall;

-- 2. Every profile has a companion allowance set (none left null).
select count(*) as profiles_missing_allowance
from public.profiles where companion_daily_limit is null;

-- 3. Paid tiers kept their grandfathered cosmetics access.
select supporter_tier, is_founding_member, legacy_cosmetics, companion_daily_limit, count(*)
from public.profiles
group by supporter_tier, is_founding_member, legacy_cosmetics, companion_daily_limit
order by 1, 2;

-- 4. The two active Stripe subscribers still show their correct tier/lifetime
--    status (check these two accounts by email directly, by hand, since this
--    file has no real emails in it).
-- select email, supporter_tier, is_supporter, is_founding_member, companion_daily_limit
-- from public.profiles where email in ('<subscriber 1 email>', '<subscriber 2 email>');

-- 5. RLS is still enabled everywhere it was before (plus the new tables).
select relname, relrowsecurity
from pg_class c join pg_namespace n on c.relnamespace = n.oid
where n.nspname = 'public' and relkind = 'r' and not relrowsecurity;
-- ^ should return ZERO rows -- anything listed here has RLS off and needs attention.

-- 6. Nothing is sitting with 0 companion allowance that shouldn't be.
select email, supporter_tier, companion_daily_limit
from public.profiles
where companion_daily_limit <= 0;
-- ^ should return ZERO rows.
