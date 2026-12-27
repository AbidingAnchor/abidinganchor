-- EMERGENCY ROLLBACK -- only run this if something goes wrong after the
-- production migration batch and needs to be undone quickly.
--
-- ON TRANSACTION BOUNDARIES: apply each of the 13 migration files with
-- `psql -1` (single-transaction mode), one file at a time, in filename
-- order. If one file errors partway through, Postgres automatically rolls
-- back just that file -- the schema is left exactly as it was before that
-- file ran, and you know exactly which file to investigate. Never apply
-- multiple files in one combined transaction.
--
-- ON COMPANION-ALLOWANCE BACKFILL: companion_daily_limit and
-- legacy_cosmetics are both fully derived, deterministically, from
-- supporter_tier and is_founding_member. There is no backfill data to
-- "lose" -- if these ever need resetting, re-running the same backfill
-- logic from membership_allowances.sql reproduces the exact same values.
--
-- ON MIGRATION HISTORY: after applying each file successfully, insert a
-- matching row into supabase_migrations.schema_migrations (version = the
-- file's leading timestamp, name = the rest of the filename) so Supabase's
-- own tracking stays in sync. This closes the drift gap this investigation
-- found (several April changes were applied outside that tracking table).
--
-- Fastest, safest first move if something looks wrong: disable the new
-- triggers. This alone stops anything they might be blocking, in under a
-- second, with zero data loss, and is itself reversible (just re-enable).

alter table public.testimonies disable trigger testimonies_guard;
alter table public.testimonies disable trigger testimonies_update_guard;
alter table public.prayer_wall disable trigger prayer_wall_guard;
alter table public.fellowship_posts disable trigger fellowship_posts_guard;
alter table public.fellowship_messages disable trigger fellowship_messages_guard;
alter table public.profiles disable trigger protect_account_privileges;
alter table public.community_posts disable trigger community_posts_guard;
alter table public.community_replies disable trigger community_replies_guard;
alter table public.community_replies disable trigger community_replies_parent;

-- If that's not enough and a full teardown of the new objects is needed,
-- run the statements below. Nothing here touches journal_entries, profiles
-- data, or any existing subscriber record -- it only removes what this
-- batch added. The brand-new tables are dropped with CASCADE, which also
-- removes their own policies/triggers along with them.
--
-- STOP -- do this first, every time, before any DROP below: these new tables
-- may already hold real rows created by real users AFTER the migration ran
-- (new study notebooks, community posts, fellowship messages, etc). Dropping
-- them destroys that activity permanently. Before dropping anything, take a
-- fresh data snapshot of just the new tables (same approach as
-- _backup-before-migration.cjs, scoped to this table list) so that activity
-- isn't silently lost. Only drop after that snapshot exists, or after
-- confirming with Drew that no real post-migration activity exists yet
-- (e.g. rolling back minutes after applying, before any user has touched the
-- new features).

-- New tables (safe to drop -- nothing pre-existing depended on these):
-- drop table if exists public.account_deletion_requests cascade;
-- drop table if exists public.ai_request_metrics cascade;
-- drop table if exists public.ai_spend_circuit cascade;
-- drop table if exists public.blocked_users cascade;
-- drop table if exists public.community_encouragements cascade;
-- drop table if exists public.community_posts cascade;
-- drop table if exists public.community_replies cascade;
-- drop table if exists public.community_saves cascade;
-- drop table if exists public.feedback_messages cascade;
-- drop table if exists public.monthly_checkout_claims cascade;
-- drop table if exists public.stripe_checkout_intents cascade;
-- drop table if exists public.stripe_entitlement_applications cascade;
-- drop table if exists public.stripe_reconciliation cascade;
-- drop table if exists public.stripe_webhook_events cascade;
-- drop table if exists public.study_notebooks cascade;
-- drop table if exists public.user_preferences cascade;

-- New/replaced functions this batch introduced (dropping these is harmless --
-- the OLD live app never calls any of them):
-- drop function if exists public.account_is_banned(uuid);
-- drop function if exists public.account_is_muted(uuid);
-- drop function if exists public.commit_ai_spend(bigint, bigint);
-- drop function if exists public.community_author_visible(uuid);
-- drop function if exists public.community_display_name(uuid);
-- drop function if exists public.community_subject_visible(text, uuid);
-- drop function if exists public.count_profiles_active_since(date);
-- drop function if exists public.create_fellowship(text, text);
-- drop function if exists public.create_fellowship_invite(uuid);
-- drop function if exists public.get_own_profile();
-- drop function if exists public.get_visible_profile(uuid);
-- drop function if exists public.guard_community_insert();
-- drop function if exists public.guard_community_reply();
-- drop function if exists public.guard_testimony_update();
-- drop function if exists public.is_account_admin();
-- drop function if exists public.is_fellowship_admin(uuid);
-- drop function if exists public.is_fellowship_member(uuid);
-- drop function if exists public.join_fellowship_with_invite(text);
-- drop function if exists public.list_anchored_together();
-- drop function if exists public.list_community_activity(integer);
-- drop function if exists public.list_fellowship_invites(uuid);
-- drop function if exists public.list_my_saves();
-- drop function if exists public.list_reports_for_review();
-- drop function if exists public.moderate_ban_user(uuid);
-- drop function if exists public.moderate_community_content(text, uuid, boolean);
-- drop function if exists public.moderate_mute_user(uuid, timestamptz);
-- drop function if exists public.profile_visible_to_viewer(uuid);
-- drop function if exists public.protect_account_privileges();
-- drop function if exists public.read_ai_spend();
-- drop function if exists public.release_ai_spend(bigint);
-- drop function if exists public.release_ai_usage(uuid, date);
-- drop function if exists public.reserve_ai_spend(bigint, bigint);
-- drop function if exists public.reserve_ai_usage(uuid, integer, date);
-- drop function if exists public.review_report(uuid, text, text);
-- drop function if exists public.revoke_fellowship_invite(uuid);
-- drop function if exists public.search_profiles_public(text);
-- drop function if exists public.update_fellowship_details(uuid, text, text, text, text);

-- New columns on EXISTING tables (only companion_daily_limit/legacy_cosmetics
-- on profiles are genuinely new -- role/is_banned/muted_until/banned_at
-- already existed in production before any of this). Dropping these loses
-- the companion-allowance data, so only do this as an absolute last resort:
-- alter table public.profiles drop column if exists companion_daily_limit;
-- alter table public.profiles drop column if exists legacy_cosmetics;

-- Policies and grants added to EXISTING tables (profiles, reports,
-- prayer_wall, testimonies, fellowships, fellowship_invites,
-- fellowship_members, fellowship_posts, ai_logs, ai_conversations) are not
-- itemized here one-by-one -- their exact PRE-migration definitions are
-- recorded in production_schema_snapshot.json (taken before anything was
-- applied). Treat that file as the source of truth for restoring any one of
-- them precisely, if the trigger-disable step above isn't enough.

-- Full data restore (only if data itself needs restoring, not just schema):
-- Use the backup folder created by _backup-before-migration.cjs
-- (backups/pre-migration-<timestamp>/*.json) -- these are plain JSON
-- row dumps per table, to be restored by hand or with a small script if
-- this is ever actually needed.
