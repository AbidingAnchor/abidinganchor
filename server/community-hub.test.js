import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { byNewest, containsPrivateContact, passageForDate, shareSearch } from '../src/lib/communityHub.js'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const ADMIN = '33333333-3333-4333-8333-333333333333'

async function database() {
  const db = new PGlite()
  await db.exec(read('scripts/isolated/bootstrap.sql'))
  for (const migration of [
    'supabase/migrations/20260416220000_ai_logs.sql',
    'supabase/migrations/20261217140000_security_stability.sql',
    'supabase/migrations/20261217150000_fellowship_lock_and_bound_checkout.sql',
    'supabase/migrations/20260416203000_testimonies.sql',
    'supabase/migrations/20261218060000_community_fellowship.sql',
    'supabase/migrations/20261219040000_release_blockers.sql',
  ]) {
    await db.exec(read(migration))
  }
  await db.exec(`
    insert into auth.users (id, email) values
      ('${A}', 'reader@example.com'),
      ('${B}', 'friend@example.com'),
      ('${ADMIN}', 'admin@example.com');
    insert into public.profiles (id, email, is_admin, supporter_tier, is_founding_member) values
      ('${A}', 'reader@example.com', false, 'free', false),
      ('${B}', 'friend@example.com', false, 'monthly', true),
      ('${ADMIN}', 'admin@example.com', true, 'lifetime', true);
    create table public.journal_entries (
      id uuid primary key default gen_random_uuid(),
      user_id uuid,
      body text,
      created_at timestamptz default now()
    );
    insert into public.journal_entries (user_id, body)
      values ('${A}', 'private journal line about a secret prayer');
  `)
  return db
}

async function asUser(db, id) {
  await db.exec('reset role')
  await db.exec(`select set_config('request.jwt.claim.sub', '${id}', false)`)
  await db.exec('set role authenticated')
}

test('community helpers stay chronological and do not treat contact text as shareable', () => {
  const rows = byNewest([
    { id: '1', created_at: '2026-12-18T00:00:00Z', reactions: 50 },
    { id: '2', created_at: '2026-12-18T01:00:00Z', reactions: 0 },
  ])
  assert.equal(rows[0].id, '2')
  assert.equal(containsPrivateContact('meet me at quiet.hour@example.com'), true)
  assert.equal(containsPrivateContact('John 3:16'), false)
  const passage = passageForDate(new Date('2026-12-18T12:00:00Z'), [{ ref: 'a' }, { ref: 'b' }])
  assert.ok(passage.ref)
  assert.deepEqual(shareSearch(new URLSearchParams('section=scripture&ref=John%203:16&text=For%20God')), {
    section: 'scripture',
    ref: 'John 3:16',
    text: 'For God',
  })
})

test('community privacy, blocking, reports, and fellowship controls hold on an isolated database', async () => {
  const db = await database()
  const source = await db.query(`
    select proname, prosrc from pg_proc
    where proname in ('list_community_activity', 'community_display_name', 'list_my_saves', 'list_reports_for_review')
  `)
  for (const row of source.rows) {
    assert.equal(/journal|personal_prayer|->>'\s*email\s*'|stripe|price_id/i.test(row.prosrc), false, row.proname)
  }
  assert.equal((await db.query(`select to_regclass('public.direct_messages') as name`)).rows[0].name, null)

  await asUser(db, A)
  const created = await db.query(`select public.create_fellowship('Morning study', 'A quiet group') as result`)
  const fellowshipId = created.rows[0].result.id
  await db.query(`
    select public.update_fellowship_details('${fellowshipId}'::uuid, 'Morning study', 'A quiet group', 'Be kind. No fundraising.', 'bible_study')
  `)
  const membership = await db.query(`select count(*)::int as count from public.fellowship_members where fellowship_id = '${fellowshipId}'`)
  assert.equal(membership.rows[0].count, 1)
  const invites = await db.query(`select * from public.list_fellowship_invites('${fellowshipId}'::uuid)`)
  assert.equal(invites.rows.length, 1)
  const first = await db.query(`
    insert into public.community_posts (user_id, category, body, scripture_ref)
    values ('${A}', 'scripture', 'This passage gives me courage.', 'Joshua 1:9')
    returning id
  `)
  const second = await db.query(`
    insert into public.community_posts (user_id, category, body)
    values ('${A}', 'faith', 'I am grateful for ordinary faithfulness.')
    returning id
  `)
  await db.query(`
    insert into public.community_encouragements (user_id, post_id, kind)
    values ('${A}', '${first.rows[0].id}', 'amen')
  `)
  await db.query(`
    insert into public.prayer_wall (user_id, content, is_anonymous)
    values ('${A}', 'Please pray for a private journal line about a secret prayer', true)
  `)
  const activity = await db.query(`select * from public.list_community_activity(10)`)
  assert.equal(activity.rows[0].subject_type, 'prayer_wall')
  const faithIndex = activity.rows.findIndex((row) => row.subject_id === second.rows[0].id)
  const scriptureIndex = activity.rows.findIndex((row) => row.subject_id === first.rows[0].id)
  assert.ok(faithIndex >= 0 && faithIndex < scriptureIndex)
  assert.equal(activity.rows.some((row) => String(row.excerpt).includes('reader@example.com')), false)
  assert.equal(activity.rows.some((row) => String(row.excerpt).includes('private journal line') && row.subject_type !== 'prayer_wall'), false)
  const prayer = activity.rows.find((row) => row.subject_type === 'prayer_wall')
  assert.equal(prayer.anonymous, true)
  assert.equal(prayer.author_label, null)

  const emailDenied = await db.query(`
    insert into public.community_posts (user_id, category, body)
    values ('${A}', 'question', 'Email me at reader@example.com')
  `).then(() => 'inserted', (error) => error.message)
  assert.match(emailDenied, /Email addresses stay private/i)

  await asUser(db, B)
  const hiddenGroup = await db.query(`select count(*)::int as count from public.fellowships where id = '${fellowshipId}'`)
  assert.equal(hiddenGroup.rows[0].count, 0)
  const inviteDenied = await db.query(`select * from public.list_fellowship_invites('${fellowshipId}'::uuid)`).then(() => 'listed', (error) => error.message)
  assert.match(inviteDenied, /admin/i)
  await db.query(`select public.join_fellowship_with_invite('${invites.rows[0].invite_code}')`)
  const joined = await db.query(`select count(*)::int as count from public.fellowships where id = '${fellowshipId}'`)
  assert.equal(joined.rows[0].count, 1)
  const removeAdmin = await db.query(`
    delete from public.fellowship_members
    where fellowship_id = '${fellowshipId}' and user_id = '${A}'
    returning user_id
  `)
  assert.equal(removeAdmin.rows.length, 0)
  const adminRemains = await db.query(`
    select role from public.fellowship_members
    where fellowship_id = '${fellowshipId}' and user_id = '${A}'
  `)
  assert.equal(adminRemains.rows[0].role, 'admin')
  const beforeBlock = await db.query(`select count(*)::int as count from public.community_posts`)
  assert.equal(beforeBlock.rows[0].count, 2)
  const friendsPost = await db.query(`
    insert into public.community_posts (user_id, category, body)
    values ('${B}', 'question', 'How do you abide when the day is loud?')
    returning id
  `)
  await asUser(db, A)
  await db.query(`
    insert into public.community_saves (user_id, subject_type, subject_id)
    values ('${A}', 'community_post', '${friendsPost.rows[0].id}')
  `)
  const savedBefore = await db.query(`select count(*)::int as count from public.list_my_saves()`)
  assert.equal(savedBefore.rows[0].count, 1)
  await asUser(db, B)
  await db.query(`insert into public.blocked_users (blocker_id, blocked_id) values ('${B}', '${A}')`)
  const afterBlock = await db.query(`select count(*)::int as count from public.community_posts`)
  assert.equal(afterBlock.rows[0].count, 1)
  const blockedActivity = await db.query(`select excerpt from public.list_community_activity(10)`)
  assert.equal(blockedActivity.rows.length, 1)
  assert.match(blockedActivity.rows[0].excerpt, /loud/)
  await db.query(`
    insert into public.reports (reported_by, reported_user_id, content_type, content_id, reason)
    values ('${B}', '${A}', 'community_post', '${second.rows[0].id}', 'Spam')
  `)
  const strangerReports = await db.query(`select count(*)::int as count from public.list_reports_for_review()`)
  assert.equal(strangerReports.rows[0].count, 0)
  const moderateDenied = await db.query(`
    select public.moderate_community_content('community_post', '${second.rows[0].id}', true)
  `).then(() => 'hidden', (error) => error.message)
  assert.match(moderateDenied, /administrator/i)

  await asUser(db, A)
  const stillMine = await db.query(`select count(*)::int as count from public.community_posts`)
  assert.equal(stillMine.rows[0].count, 2)
  const hiddenSave = await db.query(`select count(*)::int as count from public.list_my_saves()`)
  assert.equal(hiddenSave.rows[0].count, 0)
  const tier = await db.query(`select supporter_tier, is_founding_member from public.profiles where id = '${B}'`)
  assert.equal(tier.rows[0].supporter_tier, 'monthly')
  assert.equal(tier.rows[0].is_founding_member, true)

  await asUser(db, ADMIN)
  const queue = await db.query(`select id, excerpt from public.list_reports_for_review()`)
  assert.equal(queue.rows.length, 1)
  assert.equal(String(queue.rows[0].excerpt).includes('reader@example.com'), false)
  await db.query(`select public.review_report('${queue.rows[0].id}', 'actioned', 'Removed from the public feed')`)
  await db.query(`select public.moderate_community_content('community_post', '${second.rows[0].id}', true)`)
  const reviewed = await db.query(`select status from public.reports where id = '${queue.rows[0].id}'`)
  assert.equal(reviewed.rows[0].status, 'actioned')

  await db.exec('reset role')
  await db.exec('set role anon')
  const anonDenied = await db.query(`select count(*)::int as count from public.community_posts`).then(() => 'read', (error) => error.message)
  assert.match(anonDenied, /permission denied/i)
})

test('ordinary accounts cannot change role or bypass bans, mutes, hidden prayers, or blocks', async () => {
  const db = await database()
  await db.exec(`
    grant select, insert, update, delete on public.profiles to authenticated;
    grant select, insert, update, delete on public.prayer_wall to authenticated;
    grant select, insert, delete on public.blocked_users to authenticated;
  `)
  await asUser(db, A)
  await db.query(`update public.profiles set role = 'admin', is_banned = false, muted_until = null where id = '${A}'`)
  const frozen = await db.query(`select role, is_banned from public.profiles where id = '${A}'`)
  assert.equal(frozen.rows[0].role, 'user')
  assert.equal(frozen.rows[0].is_banned, false)

  const muteDenied = await db.query(`select public.moderate_mute_user('${B}'::uuid, now() + interval '1 hour')`).then(() => 'muted', (error) => error.message)
  assert.match(muteDenied, /moderator/i)

  await db.exec('reset role')
  await db.exec(`update public.profiles set is_banned = true where id = '${A}'`)
  await asUser(db, A)
  const bannedInsert = await db.query(`
    insert into public.prayer_wall (user_id, content, is_anonymous)
    values ('${A}', 'Please pray with me tonight.', true)
  `).then(() => 'inserted', (error) => error.message)
  assert.match(bannedInsert, /cannot share/i)

  await db.exec('reset role')
  await db.exec(`update public.profiles set is_banned = false, muted_until = now() + interval '2 hours' where id = '${A}'`)
  await asUser(db, A)
  const mutedInsert = await db.query(`
    insert into public.prayer_wall (user_id, content, is_anonymous)
    values ('${A}', 'Please pray with me tonight.', true)
  `).then(() => 'inserted', (error) => error.message)
  assert.match(mutedInsert, /muted/i)

  await db.exec('reset role')
  await db.exec(`update public.profiles set muted_until = null where id = '${A}'`)
  await asUser(db, A)
  const posted = await db.query(`
    insert into public.prayer_wall (user_id, content, is_anonymous)
    values ('${A}', 'Please pray for wisdom.', true)
    returning id
  `)
  await db.exec('reset role')
  await db.exec(`update public.prayer_wall set hidden = true where id = '${posted.rows[0].id}'`)
  await asUser(db, B)
  const hiddenSeen = await db.query(`select count(*)::int as count from public.prayer_wall where id = '${posted.rows[0].id}'`)
  assert.equal(hiddenSeen.rows[0].count, 0)
  await db.query(`insert into public.blocked_users (blocker_id, blocked_id) values ('${B}', '${A}')`)
  await db.exec('reset role')
  await db.exec(`update public.prayer_wall set hidden = false where id = '${posted.rows[0].id}'`)
  await asUser(db, B)
  const blockedSeen = await db.query(`select count(*)::int as count from public.prayer_wall where id = '${posted.rows[0].id}'`)
  assert.equal(blockedSeen.rows[0].count, 0)

  await asUser(db, ADMIN)
  await db.query(`select public.moderate_mute_user('${B}'::uuid, now() + interval '1 hour')`)
  await db.exec('reset role')
  const muted = await db.query(`select muted_until > now() as active from public.profiles where id = '${B}'`)
  assert.equal(muted.rows[0].active, true)
})
