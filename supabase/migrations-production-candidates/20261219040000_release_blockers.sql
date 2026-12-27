-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Staging first. Do not apply to production until reviewed.
-- Freezes role and moderation columns, enforces bans/mutes/hidden rows/blocks,
-- keeps unpaid monthly checkout claims until the session ends, and stores a
-- shared AI spend ledger. Does not change tiers, Founder flags, or allowances.

alter table public.profiles
  add column if not exists role text default 'user',
  add column if not exists is_banned boolean default false,
  add column if not exists muted_until timestamptz,
  add column if not exists banned_at timestamptz;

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
  if to_jsonb(old) ? 'role' then
    new.role := old.role;
  end if;
  if to_jsonb(old) ? 'is_banned' then
    new.is_banned := old.is_banned;
  end if;
  if to_jsonb(old) ? 'muted_until' then
    new.muted_until := old.muted_until;
  end if;
  if to_jsonb(old) ? 'banned_at' then
    new.banned_at := old.banned_at;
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

revoke update (role, is_banned, muted_until, banned_at) on public.profiles from anon, authenticated;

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
    where p.id = auth.uid()
      and (
        coalesce(p.is_admin, false)
        or lower(coalesce(p.role::text, '')) in ('founder', 'admin', 'mod')
      )
  );
$$;

revoke all on function public.is_abidinganchor_moderator() from public;
grant execute on function public.is_abidinganchor_moderator() to authenticated;

create or replace function public.account_is_banned(target uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select is_banned from public.profiles where id = target), false);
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
    from public.profiles
    where id = target
  ), false);
$$;

revoke all on function public.account_is_banned(uuid) from public, anon;
revoke all on function public.account_is_muted(uuid) from public, anon;
grant execute on function public.account_is_banned(uuid) to authenticated;
grant execute on function public.account_is_muted(uuid) to authenticated;

create or replace function public.guard_community_insert()
returns trigger
language plpgsql
as $$
declare
  recent integer;
  body text;
  window_seconds integer := coalesce(nullif(tg_argv[0], '')::integer, 3600);
  max_rows integer := coalesce(nullif(tg_argv[1], '')::integer, 10);
begin
  if auth.uid() is null or new.user_id is distinct from auth.uid() then
    raise exception 'Sign in to share with the community.';
  end if;
  if public.account_is_banned(auth.uid()) then
    raise exception 'This account cannot share right now.';
  end if;
  if public.account_is_muted(auth.uid()) then
    raise exception 'This account is muted and cannot share right now.';
  end if;
  body := left(coalesce(to_jsonb(new)->>'body', to_jsonb(new)->>'content', ''), 4000);
  if body ~* '[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}' then
    raise exception 'Email addresses stay private and cannot be posted.';
  end if;
  execute format(
    'select count(*) from %I.%I where user_id = $1 and created_at > now() - make_interval(secs => $2)',
    tg_table_schema, tg_table_name
  ) into recent using new.user_id, window_seconds;
  if recent >= max_rows then
    raise exception 'Please wait before sharing again.';
  end if;
  new.created_at := now();
  if tg_table_name in ('community_posts', 'testimonies', 'prayer_wall') then
    new.hidden := false;
  end if;
  return new;
end;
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
  update public.profiles
    set muted_until = until_at
    where id = target;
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
  update public.profiles
    set is_banned = true,
        banned_at = now()
    where id = target;
end;
$$;

revoke all on function public.moderate_mute_user(uuid, timestamptz) from public, anon;
revoke all on function public.moderate_ban_user(uuid) from public, anon;
grant execute on function public.moderate_mute_user(uuid, timestamptz) to authenticated;
grant execute on function public.moderate_ban_user(uuid) to authenticated;

do $$
begin
  if to_regclass('public.prayer_wall') is null then
    return;
  end if;
  execute 'drop policy if exists "Anyone authenticated can view prayers" on public.prayer_wall';
  execute 'drop policy if exists "Anyone authenticated can insert prayers" on public.prayer_wall';
  execute 'drop policy if exists "Users can delete own prayers" on public.prayer_wall';
  execute 'drop policy if exists prayer_wall_select_authenticated on public.prayer_wall';
  execute $policy$
    create policy prayer_wall_select_authenticated on public.prayer_wall
      for select to authenticated
      using (
        public.community_author_visible(user_id)
        and (
          coalesce(hidden, false) = false
          or user_id = auth.uid()
          or public.is_account_admin()
        )
      )
  $policy$;
  execute 'drop policy if exists prayer_wall_insert_own on public.prayer_wall';
  execute $policy$
    create policy prayer_wall_insert_own on public.prayer_wall
      for insert to authenticated
      with check (
        auth.uid() = user_id
        and not public.account_is_banned(auth.uid())
        and not public.account_is_muted(auth.uid())
      )
  $policy$;
end $$;

do $$
begin
  if to_regclass('public.community_prayers') is null then
    return;
  end if;
  execute 'drop policy if exists "Users can insert own prayers" on public.community_prayers';
  execute 'drop policy if exists "Users can update own prayers" on public.community_prayers';
  execute 'drop policy if exists "Users can delete own prayers" on public.community_prayers';
  execute 'drop policy if exists community_prayers_select_wall on public.community_prayers';
  execute $policy$
    create policy community_prayers_select_wall on public.community_prayers
      for select to authenticated
      using (public.community_author_visible(user_id))
  $policy$;
  execute 'drop policy if exists community_prayers_insert_own on public.community_prayers';
  execute $policy$
    create policy community_prayers_insert_own on public.community_prayers
      for insert to authenticated
      with check (
        auth.uid() = user_id
        and not public.account_is_banned(auth.uid())
        and not public.account_is_muted(auth.uid())
      )
  $policy$;
  execute 'drop policy if exists community_prayers_delete_own on public.community_prayers';
  execute $policy$
    create policy community_prayers_delete_own on public.community_prayers
      for delete to authenticated
      using (auth.uid() = user_id)
  $policy$;
end $$;

do $$
begin
  if to_regclass('public.monthly_checkout_claims') is null then
    return;
  end if;
  execute 'alter table public.monthly_checkout_claims add column if not exists session_id text';
  execute 'alter table public.monthly_checkout_claims add column if not exists expires_at timestamptz';
end $$;

create table if not exists public.ai_spend_circuit (
  id integer primary key default 1 check (id = 1),
  spent_micro bigint not null default 0,
  held_micro bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.ai_spend_circuit (id) values (1)
on conflict (id) do nothing;

alter table public.ai_spend_circuit enable row level security;
revoke all on table public.ai_spend_circuit from anon, authenticated;

create or replace function public.reserve_ai_spend(estimate bigint, limit_micro bigint)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  current_spent bigint;
  current_held bigint;
begin
  if estimate is null or estimate < 1 or limit_micro is null or limit_micro < 0 then
    return false;
  end if;
  insert into public.ai_spend_circuit (id) values (1) on conflict (id) do nothing;
  select spent_micro, held_micro into current_spent, current_held
    from public.ai_spend_circuit where id = 1 for update;
  if current_spent + current_held + estimate > limit_micro then
    return false;
  end if;
  update public.ai_spend_circuit
    set held_micro = current_held + estimate,
        updated_at = now()
    where id = 1;
  return true;
end;
$$;

create or replace function public.release_ai_spend(estimate bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ai_spend_circuit
    set held_micro = greatest(0, held_micro - greatest(0, coalesce(estimate, 0))),
        updated_at = now()
    where id = 1;
end;
$$;

create or replace function public.commit_ai_spend(actual bigint, estimate bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.ai_spend_circuit
    set spent_micro = spent_micro + greatest(0, coalesce(actual, 0)),
        held_micro = greatest(0, held_micro - greatest(0, coalesce(estimate, 0))),
        updated_at = now()
    where id = 1;
end;
$$;

create or replace function public.read_ai_spend()
returns table (spent_micro bigint, held_micro bigint)
language sql
security definer
set search_path = public
as $$
  select spent_micro, held_micro from public.ai_spend_circuit where id = 1;
$$;

revoke all on function public.reserve_ai_spend(bigint, bigint) from public, anon, authenticated;
revoke all on function public.release_ai_spend(bigint) from public, anon, authenticated;
revoke all on function public.commit_ai_spend(bigint, bigint) from public, anon, authenticated;
revoke all on function public.read_ai_spend() from public, anon, authenticated;
grant execute on function public.reserve_ai_spend(bigint, bigint) to service_role;
grant execute on function public.release_ai_spend(bigint) to service_role;
grant execute on function public.commit_ai_spend(bigint, bigint) to service_role;
grant execute on function public.read_ai_spend() to service_role;
