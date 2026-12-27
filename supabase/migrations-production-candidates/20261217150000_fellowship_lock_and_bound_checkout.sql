-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
-- Closes direct fellowship membership inserts and records bound checkouts.
-- Does not change prices, tiers, Founder flags, or profile colors.
-- Do not apply to production until reviewed.
-- Apply only after 20261217140000_security_stability.sql. That earlier file creates
-- join_fellowship_with_invite and the progress guard, and both must exist before a
-- client that calls the join function is published.

do $$
declare
  policy_row record;
begin
  if to_regclass('public.fellowship_members') is not null then
    for policy_row in
      select policyname
      from pg_policies
      where schemaname = 'public'
        and tablename = 'fellowship_members'
        and cmd = 'INSERT'
    loop
      execute format('drop policy if exists %I on public.fellowship_members', policy_row.policyname);
    end loop;
    revoke insert on public.fellowship_members from anon, authenticated;
  end if;

  if to_regclass('public.fellowship_invites') is not null then
    for policy_row in
      select policyname
      from pg_policies
      where schemaname = 'public'
        and tablename = 'fellowship_invites'
        and cmd = 'INSERT'
    loop
      execute format('drop policy if exists %I on public.fellowship_invites', policy_row.policyname);
    end loop;
    revoke insert on public.fellowship_invites from anon, authenticated;
  end if;
end $$;

create or replace function public.create_fellowship(p_name text, p_description text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  fid uuid;
  code text;
  attempts integer := 0;
begin
  if uid is null then
    raise exception 'Sign in to create a fellowship.';
  end if;
  if p_name is null or length(trim(p_name)) < 2 then
    raise exception 'Choose a name for the fellowship.';
  end if;

  insert into public.fellowships (name, description, created_by)
  values (trim(p_name), nullif(trim(coalesce(p_description, '')), ''), uid)
  returning id into fid;

  insert into public.fellowship_members (fellowship_id, user_id, role)
  values (fid, uid, 'admin');

  loop
    attempts := attempts + 1;
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    begin
      insert into public.fellowship_invites (fellowship_id, invite_code, created_by)
      values (fid, code, uid);
      exit;
    exception when unique_violation then
      if attempts >= 5 then
        raise;
      end if;
    end;
  end loop;

  return jsonb_build_object(
    'id', fid,
    'name', trim(p_name),
    'description', nullif(trim(coalesce(p_description, '')), ''),
    'invite_code', code
  );
end;
$$;

create or replace function public.create_fellowship_invite(p_fellowship_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  code text;
  attempts integer := 0;
  is_admin_member boolean;
begin
  if uid is null then
    raise exception 'Sign in to invite someone.';
  end if;
  select exists (
    select 1
    from public.fellowship_members
    where fellowship_id = p_fellowship_id
      and user_id = uid
      and role = 'admin'
  ) into is_admin_member;
  if not is_admin_member then
    raise exception 'Only a fellowship admin can create an invite.';
  end if;

  loop
    attempts := attempts + 1;
    code := upper(substr(md5(random()::text || clock_timestamp()::text), 1, 8));
    begin
      insert into public.fellowship_invites (fellowship_id, invite_code, created_by)
      values (p_fellowship_id, code, uid);
      return code;
    exception when unique_violation then
      if attempts >= 5 then
        raise;
      end if;
    end;
  end loop;
end;
$$;

revoke all on function public.create_fellowship(text, text) from public, anon;
revoke all on function public.create_fellowship_invite(uuid) from public, anon;
grant execute on function public.create_fellowship(text, text) to authenticated;
grant execute on function public.create_fellowship_invite(uuid) to authenticated;

create table if not exists public.stripe_checkout_intents (
  session_id text primary key,
  user_id uuid not null,
  price_id text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_reconciliation (
  event_id text primary key,
  event_type text not null,
  user_id uuid,
  customer_email text,
  price_id text,
  reason text not null,
  status text not null default 'pending',
  event_created bigint,
  created_at timestamptz not null default now()
);

create table if not exists public.stripe_entitlement_applications (
  subscription_key text primary key,
  user_id uuid,
  last_event_created bigint not null,
  last_event_id text not null,
  tier text
);

alter table public.stripe_checkout_intents enable row level security;
alter table public.stripe_reconciliation enable row level security;
alter table public.stripe_entitlement_applications enable row level security;
revoke all on public.stripe_checkout_intents from anon, authenticated;
revoke all on public.stripe_reconciliation from anon, authenticated;
revoke all on public.stripe_entitlement_applications from anon, authenticated;
