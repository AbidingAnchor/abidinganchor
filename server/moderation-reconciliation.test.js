// Regression coverage for the sanctuary-redesign / production-hotfix merge
// (branch merge of origin/main b49bad9 into sanctuary-redesign, Dec 26).
//
// Exercises the actual migration that moved role/is_banned/muted_until/banned_at
// off public.profiles into public.profile_moderation
// (20261219050000_restrict_moderation_fields.sql, currently staged under
// supabase/migrations-production-candidates/ — NOT yet in the tracked
// supabase/migrations/ folder) plus its follow-up fix
// (20261222200000_fix_get_own_profile_moderation.sql), against a real
// in-memory Postgres (PGlite), the same way server/community-hub.test.js does.
//
// Covers, at the database/RLS layer (where the guarantee actually lives):
//   1. A user's own get_own_profile() RPC still returns role/is_banned/
//      muted_until/banned_at for themselves (the AuthContext.jsx /
//      PrayerWall.jsx "profile loading failure" + "banned/muted" paths).
//   2. profiles.select('*') no longer returns those four columns at all —
//      confirming why PrayerWall.jsx's cross-user profile fetch must not
//      rely on them.
//   3. A plain authenticated user CANNOT read another user's
//      profile_moderation row (no cross-user moderation leak).
//   4. A moderator/admin CAN read another user's profile_moderation row
//      (moderation permissions still work after the merge).
//   5. moderate_mute_user()/moderate_ban_user() still enforce
//      moderator-only / admin-only and reject self-targeting.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

const USER = '44444444-4444-4444-8444-444444444444'
const OTHER = '55555555-5555-5555-8555-555555555555'
const MOD = '66666666-6666-6666-8666-666666666666'
const ADMIN = '77777777-7777-7777-8777-777777777777'

async function database() {
  const db = new PGlite()
  await db.exec(read('scripts/isolated/bootstrap.sql'))
  for (const migration of [
    'supabase/migrations/20260416220000_ai_logs.sql',
    'supabase/migrations/20261217140000_security_stability.sql',
    'supabase/migrations/20261218060000_community_fellowship.sql',
    'supabase/migrations/20261219040000_release_blockers.sql',
    // Staged, not yet in supabase/migrations/ — this is exactly the gap
    // flagged during the merge audit; tested here against the real file so
    // the test fails loudly if that file is ever edited incompatibly.
    'supabase/migrations-production-candidates/20261219050000_restrict_moderation_fields.sql',
    'supabase/migrations-production-candidates/20261222200000_fix_get_own_profile_moderation.sql',
  ]) {
    await db.exec(read(migration))
  }
  await db.exec(`
    insert into auth.users (id, email) values
      ('${USER}', 'user@example.com'),
      ('${OTHER}', 'other@example.com'),
      ('${MOD}', 'mod@example.com'),
      ('${ADMIN}', 'admin@example.com');
    insert into public.profiles (id, email, is_admin) values
      ('${USER}', 'user@example.com', false),
      ('${OTHER}', 'other@example.com', false),
      ('${MOD}', 'mod@example.com', false),
      ('${ADMIN}', 'admin@example.com', true);
    insert into public.profile_moderation (user_id, role, is_banned, muted_until, banned_at)
      values
        ('${USER}', 'user', false, null, null),
        ('${OTHER}', 'user', false, null, null),
        ('${MOD}', 'mod', false, null, null),
        ('${ADMIN}', 'admin', false, null, null);
  `)
  return db
}

async function asUser(db, id) {
  await db.exec('reset role')
  await db.exec(`select set_config('request.jwt.claim.sub', '${id}', false)`)
  await db.exec('set role authenticated')
}

test('get_own_profile() still returns a user their own moderation fields', async () => {
  const db = await database()
  await db.exec(`
    update public.profile_moderation set is_banned = true, banned_at = now()
    where user_id = '${USER}';
  `)
  await asUser(db, USER)
  const { rows } = await db.query(`select public.get_own_profile() as p`)
  const own = rows[0].p
  assert.equal(own.id, USER)
  assert.equal(own.is_banned, true, 'banned flag must round-trip through get_own_profile()')
  assert.ok(own.banned_at, 'banned_at must round-trip through get_own_profile()')
  await db.close()
})

test('get_own_profile() never returns moderation fields for anyone else', async () => {
  const db = await database()
  await db.exec(`
    update public.profile_moderation set is_banned = true
    where user_id = '${OTHER}';
  `)
  await asUser(db, USER)
  const { rows } = await db.query(`select public.get_own_profile() as p`)
  assert.equal(rows[0].p.id, USER)
  assert.notEqual(rows[0].p.id, OTHER)
  assert.equal(rows[0].p.is_banned, false, "a user's own get_own_profile() must not leak another account's ban status")
  await db.close()
})

test("profiles.select('*') no longer carries role/is_banned/muted_until/banned_at", async () => {
  const db = await database()
  await asUser(db, USER)
  const { rows } = await db.query(`select * from public.profiles where id = '${OTHER}'`)
  const row = rows[0]
  for (const column of ['role', 'is_banned', 'muted_until', 'banned_at']) {
    assert.equal(column in row, false, `profiles.${column} must not exist after the restriction migration`)
  }
  await db.close()
})

test('a plain user cannot read another user\'s profile_moderation row', async () => {
  const db = await database()
  await db.exec(`
    update public.profile_moderation set is_banned = true, banned_at = now()
    where user_id = '${OTHER}';
  `)
  await asUser(db, USER)
  const { rows } = await db.query(`select * from public.profile_moderation where user_id = '${OTHER}'`)
  assert.equal(rows.length, 0, "RLS must block a plain user from reading someone else's moderation row")
  await db.close()
})

test('a moderator can read another user\'s profile_moderation row', async () => {
  const db = await database()
  await db.exec(`
    update public.profile_moderation set is_banned = true, banned_at = now()
    where user_id = '${OTHER}';
  `)
  await asUser(db, MOD)
  const { rows } = await db.query(`select is_banned from public.profile_moderation where user_id = '${OTHER}'`)
  assert.equal(rows.length, 1, 'a moderator must still be able to see moderation rows for other users')
  assert.equal(rows[0].is_banned, true)
  await db.close()
})

test('moderate_mute_user() rejects a non-moderator and rejects self-targeting', async () => {
  const db = await database()
  await asUser(db, USER)
  await assert.rejects(
    db.query(`select public.moderate_mute_user('${OTHER}', now() + interval '1 day')`),
    /Only a moderator/,
  )
  await asUser(db, MOD)
  await assert.rejects(
    db.query(`select public.moderate_mute_user('${MOD}', now() + interval '1 day')`),
    /Choose another account/,
  )
  // A real moderator muting someone else still works.
  await db.query(`select public.moderate_mute_user('${OTHER}', now() + interval '1 day')`)
  const { rows } = await db.query(`select muted_until from public.profile_moderation where user_id = '${OTHER}'`)
  assert.ok(rows[0].muted_until, 'moderate_mute_user() must still apply the mute for an authorized moderator')
  await db.close()
})

test('moderate_ban_user() requires an admin, not just a moderator', async () => {
  const db = await database()
  await asUser(db, MOD)
  await assert.rejects(
    db.query(`select public.moderate_ban_user('${OTHER}')`),
    /Only an admin/,
    'a mod (not admin) must not be able to ban',
  )
  await asUser(db, ADMIN)
  await db.query(`select public.moderate_ban_user('${OTHER}')`)
  const { rows } = await db.query(`select is_banned from public.profile_moderation where user_id = '${OTHER}'`)
  assert.equal(rows[0].is_banned, true, 'moderate_ban_user() must still apply the ban for an admin')
  await db.close()
})
