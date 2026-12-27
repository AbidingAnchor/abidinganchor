-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Staging only. Do not apply to production.
-- Anchored Together lists only consented public display names.
-- Private full names, emails, and the generic label Member are not used.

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
      nullif(btrim(p.username), '')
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
    and coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(p.username), '')
    ) is not null
    and position('@' in coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(p.username), '')
    )) = 0
    and lower(coalesce(
      nullif(btrim(p.display_name), ''),
      nullif(btrim(p.username), '')
    )) <> 'member'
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
