import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

const migrations = [
  'supabase/migrations/20260416220000_ai_logs.sql',
  'supabase/migrations/20261217120000_ai_companion_privacy.sql',
  'supabase/migrations/20261217140000_security_stability.sql',
  'supabase/migrations/20261217150000_fellowship_lock_and_bound_checkout.sql',
  'supabase/migrations/20261217160000_ai_request_metrics.sql',
]

async function database() {
  const db = new PGlite()
  await db.exec(read('scripts/isolated/bootstrap.sql'))
  for (const migration of migrations) await db.exec(read(migration))
  await db.exec(`
    insert into auth.users (id, email) values
      ('11111111-1111-4111-8111-111111111111', 'reader@example.com'),
      ('22222222-2222-4222-8222-222222222222', 'supporter@example.com'),
      ('33333333-3333-4333-8333-333333333333', 'admin@example.com');
    insert into public.profiles (id, email, supporter_tier, is_admin, is_founding_member, name_color, profile_border) values
      ('11111111-1111-4111-8111-111111111111', 'reader@example.com', 'free', false, false, '#ffffff', 'none'),
      ('22222222-2222-4222-8222-222222222222', 'supporter@example.com', 'monthly', false, true, '#abc', 'gold'),
      ('33333333-3333-4333-8333-333333333333', 'admin@example.com', 'lifetime', true, true, '#fff', 'gold');
    insert into public.ai_logs (user_id) values
      ('11111111-1111-4111-8111-111111111111'),
      ('22222222-2222-4222-8222-222222222222');
    insert into public.reports (reported_by, content_type, reason) values
      ('11111111-1111-4111-8111-111111111111', 'testimony', 'Spam');
  `)
  return db
}

test('pending migrations apply on an isolated database and roles stay separated', async () => {
  const db = await database()
  const policies = await db.query(`
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('ai_logs', 'reports')
    order by tablename, policyname
  `)
  const names = policies.rows.map((row) => `${row.tablename}:${row.policyname}`)
  assert.ok(names.includes('ai_logs:ai_logs_select_own'))
  assert.equal(names.includes('ai_logs:ai_logs_select_authenticated'), false)
  assert.ok(names.includes('reports:reports_select_own'))
  assert.ok(names.includes('reports:reports_select_admin'))

  await db.exec(`select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false)`)
  await db.exec('set role authenticated')
  const ownLogs = await db.query('select user_id from public.ai_logs')
  assert.equal(ownLogs.rows.length, 1)
  assert.equal(ownLogs.rows[0].user_id, '11111111-1111-4111-8111-111111111111')
  const ownReports = await db.query('select reported_by from public.reports')
  assert.equal(ownReports.rows.length, 1)

  await db.exec(`select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false)`)
  const supporterLogs = await db.query('select user_id from public.ai_logs')
  assert.equal(supporterLogs.rows.length, 1)
  assert.equal(supporterLogs.rows[0].user_id, '22222222-2222-4222-8222-222222222222')
  const supporterReports = await db.query('select count(*)::int as count from public.reports')
  assert.equal(supporterReports.rows[0].count, 0)
  await db.exec(`
    update public.profiles
    set supporter_tier = 'lifetime', is_admin = true, is_founding_member = false, name_color = '#000'
    where id = '22222222-2222-4222-8222-222222222222'
  `)
  const supporter = await db.query(`
    select supporter_tier, is_admin, is_founding_member, name_color
    from public.profiles
    where id = '22222222-2222-4222-8222-222222222222'
  `)
  assert.equal(supporter.rows[0].supporter_tier, 'monthly')
  assert.equal(supporter.rows[0].is_admin, false)
  assert.equal(supporter.rows[0].is_founding_member, true)
  assert.equal(supporter.rows[0].name_color, '#000')

  await db.exec(`select set_config('request.jwt.claim.sub', '33333333-3333-4333-8333-333333333333', false)`)
  const adminReports = await db.query('select count(*)::int as count from public.reports')
  assert.equal(adminReports.rows[0].count, 1)

  await db.exec('reset role')
  await db.exec('set role anon')
  const anonLogs = await db.query('select count(*)::int as count from public.ai_logs')
  assert.equal(anonLogs.rows[0].count, 0)
  await db.exec('reset role')

  await db.exec('set role service_role')
  const serviceLogs = await db.query('select count(*)::int as count from public.ai_logs')
  assert.equal(serviceLogs.rows[0].count, 2)
  const reserved = await db.query(`
    select public.reserve_ai_usage('11111111-1111-4111-8111-111111111111', 5, '2026-12-17') as result
  `)
  assert.equal(reserved.rows[0].result.allowed, true)
  assert.equal(reserved.rows[0].result.count, 1)
  const blocked = await db.query(`
    select public.reserve_ai_usage('11111111-1111-4111-8111-111111111111', 1, '2026-12-17') as result
  `)
  assert.equal(blocked.rows[0].result.allowed, false)
  await db.exec('reset role')

  await db.exec(`select set_config('request.jwt.claim.sub', '11111111-1111-4111-8111-111111111111', false)`)
  await db.exec('set role authenticated')
  const created = await db.query(`select public.create_fellowship('Study', 'Quiet') as result`)
  assert.ok(created.rows[0].result.id)
  const denied = await db.query(`
    insert into public.fellowship_members (fellowship_id, user_id, role)
    values ('${created.rows[0].result.id}', '11111111-1111-4111-8111-111111111111', 'admin')
  `).then(() => 'inserted', (error) => error.message)
  assert.match(String(denied), /permission denied|row-level security/i)
  await db.exec('reset role')
  const metricColumns = await db.query(`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'ai_request_metrics'
  `)
  const columnNames = metricColumns.rows.map((row) => row.column_name)
  assert.equal(columnNames.includes('input_tokens'), true)
  assert.equal(columnNames.some((name) => /prompt|reply|summary|content/.test(name)), false)
  await db.exec('set role authenticated')
  const metricDenied = await db.query(`
    insert into public.ai_request_metrics (user_id, model, input_tokens, output_tokens, cost_micro_usd)
    values ('11111111-1111-4111-8111-111111111111', 'claude-haiku-4-5-20251001', 1, 1, 6)
  `).then(() => 'inserted', (error) => error.message)
  assert.match(String(metricDenied), /permission denied|row-level security/i)
  await db.close()
})

test('another account cannot read private or server-only profile fields', async () => {
  const db = new PGlite()
  await db.exec(read('scripts/isolated/bootstrap.sql'))
  await db.exec(`
    alter table public.profiles
      add column full_name text,
      add column display_name text,
      add column username text,
      add column avatar_url text,
      add column bio text,
      add column favorite_verse text,
      add column created_at timestamptz default now(),
      add column reading_streak integer default 0,
      add column verses_read integer default 0,
      add column lessons_completed integer default 0,
      add column supporter_since timestamptz,
      add column role text,
      add column push_token text,
      add column date_of_birth date,
      add column last_active_date date;
  `)
  await db.exec(read('supabase/migrations/20261217170000_profile_column_privacy.sql'))
  await db.exec(`
    insert into auth.users (id, email) values
      ('11111111-1111-4111-8111-111111111111', 'reader@example.com'),
      ('22222222-2222-4222-8222-222222222222', 'supporter@example.com');
    insert into public.profiles (id, email, username, display_name, push_token, date_of_birth, supporter_tier)
    values
      ('11111111-1111-4111-8111-111111111111', 'reader@example.com', 'reader', 'Reader', 'push-secret', '2000-01-01', 'free'),
      ('22222222-2222-4222-8222-222222222222', 'supporter@example.com', 'supporter', 'Supporter', 'other-secret', '1990-01-01', 'monthly');
  `)
  await db.exec(`select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false)`)
  await db.exec('set role authenticated')
  const label = await db.query(`select username from public.profiles where id = '11111111-1111-4111-8111-111111111111'`)
  assert.equal(label.rows[0].username, 'reader')
  const emailDenied = await db.query(`select email from public.profiles`).then(() => 'read', (error) => error.message)
  const tokenDenied = await db.query(`select push_token from public.profiles`).then(() => 'read', (error) => error.message)
  const birthDenied = await db.query(`select date_of_birth from public.profiles`).then(() => 'read', (error) => error.message)
  assert.match(emailDenied, /permission denied/i)
  assert.match(tokenDenied, /permission denied/i)
  assert.match(birthDenied, /permission denied/i)
  const own = await db.query(`select public.get_own_profile() as profile`)
  assert.equal(own.rows[0].profile.email, 'supporter@example.com')
  assert.equal(Object.hasOwn(own.rows[0].profile, 'push_token'), false)
  const emailSearch = await db.query(`select id from public.search_profiles_public('reader@example.com')`)
  assert.equal(emailSearch.rows.length, 0)
  const nameSearch = await db.query(`select id from public.search_profiles_public('rea')`)
  assert.equal(nameSearch.rows[0].id, '11111111-1111-4111-8111-111111111111')
  await db.exec('set role anon')
  const anonDenied = await db.query(`select username from public.profiles`).then(() => 'read', (error) => error.message)
  assert.match(anonDenied, /permission denied/i)
  await db.close()
})

test('an old client cannot reset an onboarded account when private columns are hidden', async () => {
  const db = await database()
  await db.exec(`
    alter table public.profiles
      add column onboarding_complete boolean not null default false,
      add column onboarding_completed boolean not null default false,
      add column reading_streak integer not null default 0,
      add column journal_streak integer not null default 0,
      add column prayer_streak integer not null default 0,
      add column prayer_total_minutes integer not null default 0,
      add column longest_streak integer not null default 0,
      add column last_active_date date,
      add column last_book text,
      add column last_chapter text,
      add column weekly_active_days text[] default '{}',
      add column streak_start_date date;
    update public.profiles set
      onboarding_complete = true,
      onboarding_completed = true,
      reading_streak = 4,
      last_chapter = 'JHN.3'
    where id = '22222222-2222-4222-8222-222222222222';
  `)
  await db.exec(`select set_config('request.jwt.claim.sub', '22222222-2222-4222-8222-222222222222', false)`)
  await db.exec('set role authenticated')
  await db.exec(`
    update public.profiles set
      onboarding_complete = false,
      onboarding_completed = false,
      reading_streak = 0,
      journal_streak = 0,
      prayer_streak = 0,
      prayer_total_minutes = 0,
      longest_streak = 0,
      last_book = 'GEN',
      last_chapter = 'GEN.1',
      weekly_active_days = '{}'
    where id = '22222222-2222-4222-8222-222222222222'
  `)
  const row = await db.query(`
    select onboarding_completed, reading_streak, last_chapter, supporter_tier, is_founding_member
    from public.profiles
    where id = '22222222-2222-4222-8222-222222222222'
  `)
  assert.equal(row.rows[0].onboarding_completed, true)
  assert.equal(row.rows[0].reading_streak, 4)
  assert.equal(row.rows[0].last_chapter, 'JHN.3')
  assert.equal(row.rows[0].supporter_tier, 'monthly')
  assert.equal(row.rows[0].is_founding_member, true)
  await db.close()
})
