create schema if not exists auth;

create table if not exists auth.users (
  id uuid primary key,
  email text
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then
    create role anon nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then
    create role authenticated nologin;
  end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then
    create role service_role nologin bypassrls;
  end if;
end $$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  is_admin boolean not null default false,
  is_supporter boolean not null default false,
  supporter_tier text default 'free',
  is_founding_member boolean not null default false,
  name_color text,
  profile_border text
);

create table if not exists public.ai_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id text,
  summary text,
  last_topic text,
  emotional_tone text,
  follow_up_sent boolean default false,
  follow_up_scheduled_at timestamptz,
  updated_at timestamptz
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reported_user_id uuid,
  content_type text,
  content_id uuid,
  reason text,
  reported_by uuid,
  created_at timestamptz default now()
);

create table if not exists public.fellowships (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  description text,
  created_by uuid
);

create table if not exists public.fellowship_members (
  id uuid primary key default gen_random_uuid(),
  fellowship_id uuid not null,
  user_id uuid not null,
  role text not null,
  joined_at timestamptz default now()
);

create table if not exists public.fellowship_invites (
  id uuid primary key default gen_random_uuid(),
  fellowship_id uuid not null,
  invite_code text unique,
  created_by uuid
);

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema public to anon, authenticated, service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to anon, authenticated, service_role;
