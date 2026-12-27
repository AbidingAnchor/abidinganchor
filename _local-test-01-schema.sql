-- Auto-generated pre-migration schema reconstruction from production_schema_snapshot.json
-- Run this FIRST, against a fresh empty database, before restoring data.

create extension if not exists pgcrypto;
create extension if not exists "uuid-ossp";

-- Minimal Supabase auth stand-in (NOT the real thing -- see notes)
create schema if not exists auth;
create table if not exists auth.users (id uuid primary key default gen_random_uuid(), email text);
create or replace function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('app.current_uid', true), '')::uuid
$$;

create or replace function auth.role() returns text language sql stable as $$
  select coalesce(nullif(current_setting('request.jwt.claim.role', true), ''), current_setting('app.current_role', true), 'anon')
$$;

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role nologin bypassrls; end if;
end $$;

grant usage on schema public, auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant execute on function auth.role() to anon, authenticated, service_role;

create table if not exists public."ai_conversations" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid,
  "summary" text,
  "last_topic" text,
  "emotional_tone" text,
  "follow_up_sent" boolean default false,
  "follow_up_scheduled_at" timestamptz,
  "created_at" timestamptz default now(),
  "updated_at" timestamptz default now(),
  "session_id" text,
  primary key (id)
);

create table if not exists public."ai_logs" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."ai_usage" (
  "user_id" uuid not null,
  "usage_date" date not null default CURRENT_DATE,
  "count" integer not null default 0,
  "created_at" timestamptz not null default now(),
  "updated_at" timestamptz not null default now(),
  primary key (user_id, usage_date)
);

create table if not exists public."app_updates" (
  "id" uuid not null default gen_random_uuid(),
  "version" text,
  "title" text,
  "features" text,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."community_prayers" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "content" text not null,
  "category" text not null default 'General'::text,
  "is_anonymous" boolean default true,
  "display_name" text,
  "pray_count" integer default 0,
  "created_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."fellowship_comments" (
  "id" uuid not null default gen_random_uuid(),
  "post_id" uuid,
  "user_id" uuid,
  "content" text not null,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_invites" (
  "id" uuid not null default gen_random_uuid(),
  "fellowship_id" uuid,
  "invite_code" text not null,
  "created_by" uuid,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_members" (
  "id" uuid not null default gen_random_uuid(),
  "fellowship_id" uuid,
  "user_id" uuid,
  "role" text default 'member'::text,
  "joined_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_message_reactions" (
  "id" uuid not null default gen_random_uuid(),
  "message_id" uuid not null,
  "user_id" uuid not null,
  "reaction_type" text not null,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_messages" (
  "id" uuid not null default gen_random_uuid(),
  "fellowship_id" uuid not null,
  "user_id" uuid not null,
  "content" text not null,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_posts" (
  "id" uuid not null default gen_random_uuid(),
  "fellowship_id" uuid,
  "user_id" uuid,
  "content" text not null,
  "post_type" text default 'general'::text,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowship_reactions" (
  "id" uuid not null default gen_random_uuid(),
  "post_id" uuid,
  "user_id" uuid,
  "reaction_type" text not null,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."fellowships" (
  "id" uuid not null default gen_random_uuid(),
  "name" text not null,
  "created_by" uuid,
  "created_at" timestamptz default now(),
  "description" text,
  primary key (id)
);

create table if not exists public."friendships" (
  "id" uuid not null default gen_random_uuid(),
  "requester_id" uuid not null,
  "addressee_id" uuid not null,
  "status" text default 'pending'::text,
  "created_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."gratitude_entries" (
  "id" uuid not null default uuid_generate_v4(),
  "user_id" uuid not null,
  "content" text not null,
  "created_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."highlights" (
  "id" uuid not null default uuid_generate_v4(),
  "user_id" uuid not null,
  "verse_reference" text not null,
  "verse_text" text not null,
  "color" text default 'yellow'::text,
  "created_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."journal_activity_log" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "activity_date" date not null,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."journal_entries" (
  "id" uuid not null default uuid_generate_v4(),
  "user_id" uuid not null,
  "content" text not null,
  "verse" text,
  "verse_reference" text,
  "entry_type" text default 'reflection'::text,
  "created_at" timestamptz default timezone('utc'::text, now()),
  "local_date" text,
  "mood" text,
  primary key (id)
);

create table if not exists public."personal_prayers" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid,
  "prayer_text" text not null,
  "answered" boolean default false,
  "answered_at" timestamptz,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."prayer_interactions" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "prayer_id" uuid not null,
  "created_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."prayer_wall" (
  "id" uuid not null default gen_random_uuid(),
  "content" text not null,
  "created_at" timestamptz default now(),
  "praying_count" integer default 0,
  "user_id" uuid,
  "is_anonymous" boolean default true,
  primary key (id)
);

create table if not exists public."prayers" (
  "id" uuid not null default uuid_generate_v4(),
  "user_id" uuid not null,
  "content" text not null,
  "is_answered" boolean default false,
  "created_at" timestamptz default timezone('utc'::text, now()),
  "answered_at" timestamptz,
  primary key (id)
);

create table if not exists public."profiles" (
  "id" uuid not null,
  "email" text,
  "full_name" text,
  "created_at" timestamptz default timezone('utc'::text, now()),
  "reading_streak" integer default 0,
  "last_read_date" date,
  "avatar_url" text,
  "bible_version" text default 'de4e12af7f28f599-02'::text,
  "streak_start_date" date,
  "last_active_date" date,
  "longest_streak" integer default 1,
  "verses_read" integer default 0,
  "days_in_word" integer default 0,
  "lessons_completed" integer default 0,
  "xp_points" integer default 0,
  "onboarding_complete" boolean default false,
  "growth_goals" text[],
  "faith_duration" text,
  "daily_commitment" text,
  "theological_background" text default 'Non-Denominational'::text,
  "study_depth" text default 'Standard'::text,
  "learning_paths" jsonb default '{}'::jsonb,
  "last_book" text default 'GEN'::text,
  "last_chapter" text default 'GEN.1'::text,
  "last_position" integer default 0,
  "prayer_streak" integer default 0,
  "prayer_total_minutes" integer default 0,
  "journal_streak" integer default 0,
  "weekly_active_days" text[] default '{}'::text[],
  "username" text,
  "bio" text,
  "favorite_verse" text,
  "username_changes" integer default 0,
  "username_changes_reset_at" timestamptz default now(),
  "role" text default 'user'::text,
  "is_banned" boolean not null default false,
  "muted_until" timestamptz,
  "banned_at" timestamptz,
  "daily_reminder_enabled" boolean default false,
  "daily_reminder_time" text default '08:00'::text,
  "date_of_birth" date,
  "is_supporter" boolean not null default false,
  "supporter_since" timestamptz,
  "theme_preference" text default 'automatic'::text,
  "display_name" text,
  "is_admin" boolean not null default false,
  "is_founding_member" boolean not null default false,
  "onboarding_completed" boolean not null default false,
  "supporter_tier" text default 'free'::text,
  "name_color" text default '#FFFFFF'::text,
  "profile_border" text default 'none'::text,
  "push_token" text,
  primary key (id)
);

create table if not exists public."reading_progress" (
  "id" uuid not null default uuid_generate_v4(),
  "user_id" uuid not null,
  "book" text not null,
  "chapter" integer not null,
  "completed_at" timestamptz default timezone('utc'::text, now()),
  primary key (id)
);

create table if not exists public."reports" (
  "id" uuid not null default gen_random_uuid(),
  "reported_user_id" uuid,
  "content_type" text,
  "content_id" uuid,
  "reason" text,
  "reported_by" uuid,
  "created_at" timestamptz default now(),
  primary key (id)
);

create table if not exists public."testimonies" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "content" text not null,
  "is_anonymous" boolean not null default false,
  "created_at" timestamptz not null default now(),
  primary key (id)
);

create table if not exists public."testimony_reactions" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "testimony_id" uuid not null,
  "emoji" text not null,
  "created_at" timestamptz not null default now(),
  primary key (id)
);

create table if not exists public."verse_highlights" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "book" text not null,
  "chapter" integer not null,
  "verse" integer not null,
  "color" text not null default 'gold'::text,
  "created_at" timestamptz not null default now(),
  primary key (id)
);

create table if not exists public."verse_notes" (
  "id" uuid not null default gen_random_uuid(),
  "user_id" uuid not null,
  "book" text not null,
  "chapter" integer not null,
  "verse" integer not null,
  "note_text" text not null default ''::text,
  "created_at" timestamptz not null default now(),
  primary key (id)
);

-- Foreign keys to auth.users (heuristic: profiles.id, *.user_id)
alter table public."ai_conversations" add constraint ai_conversations_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."ai_logs" add constraint ai_logs_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."ai_usage" add constraint ai_usage_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."community_prayers" add constraint community_prayers_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_comments" add constraint fellowship_comments_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_members" add constraint fellowship_members_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_message_reactions" add constraint fellowship_message_reactions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_messages" add constraint fellowship_messages_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_posts" add constraint fellowship_posts_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."fellowship_reactions" add constraint fellowship_reactions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."gratitude_entries" add constraint gratitude_entries_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."highlights" add constraint highlights_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."journal_activity_log" add constraint journal_activity_log_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."journal_entries" add constraint journal_entries_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."personal_prayers" add constraint personal_prayers_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."prayer_interactions" add constraint prayer_interactions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."prayer_wall" add constraint prayer_wall_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."prayers" add constraint prayers_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."profiles" add constraint profiles_id_fkey foreign key (id) references auth.users(id) on delete cascade;
alter table public."reading_progress" add constraint reading_progress_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."testimonies" add constraint testimonies_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."testimony_reactions" add constraint testimony_reactions_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."verse_highlights" add constraint verse_highlights_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;
alter table public."verse_notes" add constraint verse_notes_user_id_fkey foreign key (user_id) references auth.users(id) on delete cascade;

-- RLS enable (matches production snapshot)
alter table public."ai_conversations" enable row level security;
alter table public."ai_logs" enable row level security;
alter table public."ai_usage" enable row level security;
alter table public."app_updates" enable row level security;
alter table public."community_prayers" enable row level security;
alter table public."fellowship_comments" enable row level security;
alter table public."fellowship_invites" enable row level security;
alter table public."fellowship_members" enable row level security;
alter table public."fellowship_message_reactions" enable row level security;
alter table public."fellowship_messages" enable row level security;
alter table public."fellowship_posts" enable row level security;
alter table public."fellowship_reactions" enable row level security;
alter table public."fellowships" enable row level security;
alter table public."friendships" enable row level security;
alter table public."gratitude_entries" enable row level security;
alter table public."highlights" enable row level security;
alter table public."journal_activity_log" enable row level security;
alter table public."journal_entries" enable row level security;
alter table public."personal_prayers" enable row level security;
alter table public."prayer_interactions" enable row level security;
alter table public."prayer_wall" enable row level security;
alter table public."prayers" enable row level security;
alter table public."profiles" enable row level security;
alter table public."reading_progress" enable row level security;
alter table public."reports" enable row level security;
alter table public."testimonies" enable row level security;
alter table public."testimony_reactions" enable row level security;
alter table public."verse_highlights" enable row level security;
alter table public."verse_notes" enable row level security;

-- Stub versions of pre-existing production functions (names/signatures only
-- were captured, not full source -- these get properly redefined once the
-- 13 migration files run, for the ones they touch; trivial safe bodies for
-- the rest, since this sandbox only needs to validate the migration batch
-- and real backup data, not these functions' exact production behavior).
create or replace function public.delete_user() returns void language plpgsql as $$ begin end; $$;
create or replace function public.get_ministry_transparency_stats() returns json language sql as $$ select '{}'::json; $$;
create or replace function public.handle_ai_usage_updated_at() returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end; $$;
create or replace function public.handle_new_user() returns trigger language plpgsql as $$
begin return new; end; $$;
create or replace function public.increment_community_prayer_pray_count(p_prayer_id uuid) returns void language plpgsql as $$ begin end; $$;
create or replace function public.increment_prayer_wall_praying_count(p_prayer_id uuid) returns void language plpgsql as $$ begin end; $$;
create or replace function public.is_abidinganchor_moderator() returns bool language sql stable as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_admin = true);
$$;
create or replace function public.rls_auto_enable() returns event_trigger language plpgsql as $$ begin end; $$;

-- Policies (exact definitions from production)
create policy "ai_conversations_delete_own" on public."ai_conversations" for delete to authenticated using ((auth.uid() = user_id));
create policy "ai_conversations_insert_own" on public."ai_conversations" for insert to authenticated with check ((auth.uid() = user_id));
create policy "ai_conversations_select_own" on public."ai_conversations" for select to authenticated using ((auth.uid() = user_id));
create policy "ai_conversations_update_own" on public."ai_conversations" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "ai_logs_select_own" on public."ai_logs" for select to authenticated using ((auth.uid() = user_id));
create policy "Users can read own usage" on public."ai_usage" for select to public using ((auth.uid() = user_id));
create policy "Users can update own usage" on public."ai_usage" for update to public using ((auth.uid() = user_id));
create policy "Users can upsert own usage" on public."ai_usage" for insert to public with check ((auth.uid() = user_id));
create policy "Public can read app_updates" on public."app_updates" for select to anon using (true);
create policy "Users can delete own prayers" on public."community_prayers" for delete to public using ((auth.uid() = user_id));
create policy "Users can insert own prayers" on public."community_prayers" for insert to public with check ((auth.uid() = user_id));
create policy "Users can update own prayers" on public."community_prayers" for update to public using ((auth.uid() = user_id));
create policy "community_prayers_delete_own" on public."community_prayers" for delete to authenticated using ((auth.uid() = user_id));
create policy "community_prayers_insert_own" on public."community_prayers" for insert to authenticated with check ((auth.uid() = user_id));
create policy "community_prayers_select_wall" on public."community_prayers" for select to authenticated using (true);
create policy "Members can view comments" on public."fellowship_comments" for select to public using (true);
create policy "Users can add comments" on public."fellowship_comments" for insert to public with check ((user_id = auth.uid()));
create policy "Members can create invites" on public."fellowship_invites" for insert to public with check ((created_by = auth.uid()));
create policy "Members can view invites for their fellowship" on public."fellowship_invites" for select to public using ((fellowship_id IN ( SELECT fellowship_members.fellowship_id
   FROM fellowship_members
  WHERE (fellowship_members.user_id = auth.uid()))));
create policy "Users can delete their own membership" on public."fellowship_members" for delete to public using ((auth.uid() = user_id));
create policy "Users can insert their own membership" on public."fellowship_members" for insert to public with check ((user_id = auth.uid()));
create policy "Users can view their own membership" on public."fellowship_members" for select to public using ((user_id = auth.uid()));
create policy "Members can insert reactions" on public."fellowship_message_reactions" for insert to public with check ((auth.uid() = user_id));
create policy "Members can read reactions" on public."fellowship_message_reactions" for select to public using ((EXISTS ( SELECT 1
   FROM (fellowship_messages fm
     JOIN fellowship_members fmem ON ((fmem.fellowship_id = fm.fellowship_id)))
  WHERE ((fm.id = fellowship_message_reactions.message_id) AND (fmem.user_id = auth.uid())))));
create policy "Users can delete own reactions" on public."fellowship_message_reactions" for delete to public using ((auth.uid() = user_id));
create policy "Members can insert messages" on public."fellowship_messages" for insert to public with check (((auth.uid() = user_id) AND (EXISTS ( SELECT 1
   FROM fellowship_members
  WHERE ((fellowship_members.fellowship_id = fellowship_messages.fellowship_id) AND (fellowship_members.user_id = auth.uid()))))));
create policy "Members can read messages" on public."fellowship_messages" for select to public using ((EXISTS ( SELECT 1
   FROM fellowship_members
  WHERE ((fellowship_members.fellowship_id = fellowship_messages.fellowship_id) AND (fellowship_members.user_id = auth.uid())))));
create policy "Users can delete own messages" on public."fellowship_messages" for delete to public using ((auth.uid() = user_id));
create policy "Members can create posts" on public."fellowship_posts" for insert to public with check ((user_id = auth.uid()));
create policy "Members can view posts in their fellowship" on public."fellowship_posts" for select to public using ((fellowship_id IN ( SELECT fellowship_members.fellowship_id
   FROM fellowship_members
  WHERE (fellowship_members.user_id = auth.uid()))));
create policy "Users can delete posts in their fellowships" on public."fellowship_posts" for delete to public using ((EXISTS ( SELECT 1
   FROM fellowship_members
  WHERE ((fellowship_members.fellowship_id = fellowship_posts.fellowship_id) AND (fellowship_members.user_id = auth.uid())))));
create policy "Members can view reactions" on public."fellowship_reactions" for select to public using (true);
create policy "Users can add reactions" on public."fellowship_reactions" for insert to public with check ((user_id = auth.uid()));
create policy "Users can remove their own reactions" on public."fellowship_reactions" for delete to public using ((user_id = auth.uid()));
create policy "Users can create fellowships" on public."fellowships" for insert to public with check ((auth.uid() = created_by));
create policy "Users can delete own fellowships" on public."fellowships" for delete to public using ((auth.uid() = created_by));
create policy "Users can view fellowships they belong to" on public."fellowships" for select to public using (((created_by = auth.uid()) OR (id IN ( SELECT fellowship_members.fellowship_id
   FROM fellowship_members
  WHERE (fellowship_members.user_id = auth.uid())))));
create policy "Users can delete own friendships" on public."friendships" for delete to public using (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));
create policy "Users can insert friend requests" on public."friendships" for insert to public with check ((auth.uid() = requester_id));
create policy "Users can update own friendships" on public."friendships" for update to public using (((auth.uid() = addressee_id) OR (auth.uid() = requester_id)));
create policy "Users can view own friendships" on public."friendships" for select to public using (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));
create policy "friendships_delete_participants" on public."friendships" for delete to authenticated using (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));
create policy "friendships_insert_requester" on public."friendships" for insert to authenticated with check ((auth.uid() = requester_id));
create policy "friendships_select_participants" on public."friendships" for select to authenticated using (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));
create policy "friendships_update_participants" on public."friendships" for update to authenticated using (((auth.uid() = requester_id) OR (auth.uid() = addressee_id))) with check (((auth.uid() = requester_id) OR (auth.uid() = addressee_id)));
create policy "Users can manage own gratitude" on public."gratitude_entries" for all to public using ((auth.uid() = user_id));
create policy "Users can manage own highlights" on public."highlights" for all to public using ((auth.uid() = user_id));
create policy "Users can manage their own activity log" on public."journal_activity_log" for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users insert own journal activity" on public."journal_activity_log" for insert to public with check ((auth.uid() = user_id));
create policy "Users read own journal activity" on public."journal_activity_log" for select to public using ((auth.uid() = user_id));
create policy "Users can manage own journal" on public."journal_entries" for all to public using ((auth.uid() = user_id));
create policy "journal_entries_delete_own" on public."journal_entries" for delete to authenticated using ((auth.uid() = user_id));
create policy "journal_entries_insert_own" on public."journal_entries" for insert to authenticated with check ((auth.uid() = user_id));
create policy "journal_entries_select_own" on public."journal_entries" for select to authenticated using ((auth.uid() = user_id));
create policy "journal_entries_update_own" on public."journal_entries" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users can manage their own prayers" on public."personal_prayers" for all to public using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "personal_prayers_delete_own" on public."personal_prayers" for delete to authenticated using ((auth.uid() = user_id));
create policy "personal_prayers_insert_own" on public."personal_prayers" for insert to authenticated with check ((auth.uid() = user_id));
create policy "personal_prayers_select_own" on public."personal_prayers" for select to authenticated using ((auth.uid() = user_id));
create policy "personal_prayers_update_own" on public."personal_prayers" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Anyone can view interactions" on public."prayer_interactions" for select to public using ((auth.role() = 'authenticated'::text));
create policy "Users can delete own interactions" on public."prayer_interactions" for delete to public using ((auth.uid() = user_id));
create policy "Users can insert own interactions" on public."prayer_interactions" for insert to public with check ((auth.uid() = user_id));
create policy "prayer_interactions_delete_own_or_prayer_owner" on public."prayer_interactions" for delete to authenticated using (((auth.uid() = user_id) OR (EXISTS ( SELECT 1
   FROM community_prayers cp
  WHERE ((cp.id = prayer_interactions.prayer_id) AND (cp.user_id = auth.uid()))))));
create policy "prayer_interactions_insert_own" on public."prayer_interactions" for insert to authenticated with check ((auth.uid() = user_id));
create policy "prayer_interactions_select_own" on public."prayer_interactions" for select to authenticated using ((auth.uid() = user_id));
create policy "Anyone authenticated can insert prayers" on public."prayer_wall" for insert to authenticated with check (true);
create policy "Anyone authenticated can update praying_count" on public."prayer_wall" for update to authenticated using (true);
create policy "Anyone authenticated can view prayers" on public."prayer_wall" for select to authenticated using (true);
create policy "Users can delete own prayers" on public."prayer_wall" for delete to authenticated using ((auth.uid() = user_id));
create policy "prayer_wall_delete_own_or_mod" on public."prayer_wall" for delete to authenticated using (((auth.uid() = user_id) OR is_abidinganchor_moderator()));
create policy "prayer_wall_insert_own" on public."prayer_wall" for insert to authenticated with check ((auth.uid() = user_id));
create policy "prayer_wall_select_authenticated" on public."prayer_wall" for select to authenticated using (true);
create policy "Users can manage own prayers" on public."prayers" for all to public using ((auth.uid() = user_id));
create policy "prayers_delete_own" on public."prayers" for delete to authenticated using ((auth.uid() = user_id));
create policy "prayers_insert_own" on public."prayers" for insert to authenticated with check ((auth.uid() = user_id));
create policy "prayers_select_own" on public."prayers" for select to authenticated using ((auth.uid() = user_id));
create policy "prayers_update_own" on public."prayers" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "Users can insert own profile" on public."profiles" for insert to authenticated with check ((auth.uid() = id));
create policy "Users can update own profile" on public."profiles" for update to authenticated using ((auth.uid() = id)) with check ((auth.uid() = id));
create policy "Users can view own profile" on public."profiles" for select to public using ((auth.uid() = id));
create policy "profiles_insert_own" on public."profiles" for insert to authenticated with check ((auth.uid() = id));
create policy "profiles_select_authenticated" on public."profiles" for select to authenticated using (true);
create policy "profiles_select_own" on public."profiles" for select to authenticated using ((auth.uid() = id));
create policy "profiles_update_moderator" on public."profiles" for update to authenticated using (is_abidinganchor_moderator()) with check (true);
create policy "profiles_update_own" on public."profiles" for update to authenticated using ((auth.uid() = id)) with check ((auth.uid() = id));
create policy "Users can manage own reading progress" on public."reading_progress" for all to public using ((auth.uid() = user_id));
create policy "reports_insert_own" on public."reports" for insert to authenticated with check ((auth.uid() = reported_by));
create policy "reports_select_own" on public."reports" for select to authenticated using ((auth.uid() = reported_by));
create policy "testimonies_delete_own" on public."testimonies" for delete to authenticated using ((auth.uid() = user_id));
create policy "testimonies_insert_own" on public."testimonies" for insert to authenticated with check ((auth.uid() = user_id));
create policy "testimonies_select_authenticated" on public."testimonies" for select to authenticated using (true);
create policy "testimonies_update_own" on public."testimonies" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "testimony_reactions_delete_own" on public."testimony_reactions" for delete to authenticated using ((auth.uid() = user_id));
create policy "testimony_reactions_insert_own" on public."testimony_reactions" for insert to authenticated with check ((auth.uid() = user_id));
create policy "testimony_reactions_select_authenticated" on public."testimony_reactions" for select to authenticated using (true);
create policy "testimony_reactions_update_own" on public."testimony_reactions" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "verse_highlights_delete_own" on public."verse_highlights" for delete to authenticated using ((auth.uid() = user_id));
create policy "verse_highlights_insert_own" on public."verse_highlights" for insert to authenticated with check ((auth.uid() = user_id));
create policy "verse_highlights_select_own" on public."verse_highlights" for select to authenticated using ((auth.uid() = user_id));
create policy "verse_highlights_update_own" on public."verse_highlights" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));
create policy "verse_notes_delete_own" on public."verse_notes" for delete to authenticated using ((auth.uid() = user_id));
create policy "verse_notes_insert_own" on public."verse_notes" for insert to authenticated with check ((auth.uid() = user_id));
create policy "verse_notes_select_own" on public."verse_notes" for select to authenticated using ((auth.uid() = user_id));
create policy "verse_notes_update_own" on public."verse_notes" for update to authenticated using ((auth.uid() = user_id)) with check ((auth.uid() = user_id));

-- Table grants (exact, from production snapshot)
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_conversations" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_conversations" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_conversations" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_logs" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_logs" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_logs" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_usage" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_usage" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."ai_usage" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."app_updates" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."app_updates" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."app_updates" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."community_prayers" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."community_prayers" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."community_prayers" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_comments" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_comments" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_comments" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_invites" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_invites" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_invites" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_members" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_members" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_members" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_message_reactions" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_message_reactions" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_message_reactions" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_messages" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_messages" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_messages" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_posts" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_posts" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_posts" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_reactions" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_reactions" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowship_reactions" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowships" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowships" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."fellowships" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."friendships" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."friendships" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."friendships" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."gratitude_entries" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."gratitude_entries" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."gratitude_entries" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."highlights" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."highlights" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."highlights" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_activity_log" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_activity_log" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_activity_log" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_entries" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_entries" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."journal_entries" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."personal_prayers" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."personal_prayers" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."personal_prayers" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_interactions" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_interactions" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_interactions" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_wall" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_wall" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayer_wall" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayers" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayers" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."prayers" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."profiles" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."profiles" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."profiles" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reading_progress" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reading_progress" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reading_progress" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reports" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reports" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."reports" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimonies" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimonies" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimonies" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimony_reactions" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimony_reactions" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."testimony_reactions" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_highlights" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_highlights" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_highlights" to service_role;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_notes" to anon;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_notes" to authenticated;
grant DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE on public."verse_notes" to service_role;