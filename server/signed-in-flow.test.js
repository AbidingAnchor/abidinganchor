import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')
const reader = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'

test('signed-in journal, testimony, profile, and fellowship access stay isolated', async () => {
  const db = new PGlite()
  await db.exec(read('scripts/isolated/bootstrap.sql'))
  await db.exec(`
    create table if not exists public.journal_entries (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null,
      body text
    );
    create table if not exists public.testimonies (
      id uuid primary key default gen_random_uuid(),
      user_id uuid not null,
      body text
    );
    alter table public.journal_entries enable row level security;
    alter table public.testimonies enable row level security;
    create policy journal_entries_select_own on public.journal_entries
      for select to authenticated using (auth.uid() = user_id);
    create policy journal_entries_insert_own on public.journal_entries
      for insert to authenticated with check (auth.uid() = user_id);
    create policy testimonies_select_authenticated on public.testimonies
      for select to authenticated using (true);
    create policy testimonies_insert_own on public.testimonies
      for insert to authenticated with check (auth.uid() = user_id);
    grant select, insert on public.journal_entries, public.testimonies to authenticated;
  `)
  for (const migration of [
    'supabase/migrations/20260416220000_ai_logs.sql',
    'supabase/migrations/20261217120000_ai_companion_privacy.sql',
    'supabase/migrations/20261217140000_security_stability.sql',
    'supabase/migrations/20261217150000_fellowship_lock_and_bound_checkout.sql',
  ]) {
    await db.exec(read(migration))
  }
  await db.exec(`
    insert into auth.users (id, email) values
      ('${reader}', 'reader@example.com'),
      ('${other}', 'other@example.com');
    insert into public.profiles (id, email, supporter_tier, is_admin, is_founding_member, name_color, profile_border) values
      ('${reader}', 'reader@example.com', 'monthly', false, true, '#abc', 'gold'),
      ('${other}', 'other@example.com', 'lifetime', false, true, '#fff', 'none');
  `)

  await db.exec(`select set_config('request.jwt.claim.sub', '${reader}', false)`)
  await db.exec('set role authenticated')
  await db.exec(`
    insert into public.journal_entries (user_id, body) values ('${reader}', 'private note');
    insert into public.testimonies (user_id, body) values ('${reader}', 'public thanks');
  `)
  const ownJournal = await db.query('select count(*)::int as count from public.journal_entries')
  assert.equal(ownJournal.rows[0].count, 1)

  await db.exec(`select set_config('request.jwt.claim.sub', '${other}', false)`)
  const hiddenJournal = await db.query('select count(*)::int as count from public.journal_entries')
  const publicTestimony = await db.query('select count(*)::int as count from public.testimonies')
  assert.equal(hiddenJournal.rows[0].count, 0)
  assert.equal(publicTestimony.rows[0].count, 1)
  await db.exec(`
    update public.profiles
    set supporter_tier = 'free', is_founding_member = false, name_color = '#000'
    where id = '${other}'
  `)
  await db.exec('reset role')
  const preserved = await db.query(`
    select supporter_tier, is_founding_member, name_color
    from public.profiles where id = '${other}'
  `)
  assert.equal(preserved.rows[0].supporter_tier, 'lifetime')
  assert.equal(preserved.rows[0].is_founding_member, true)
  assert.equal(preserved.rows[0].name_color, '#000')

  await db.exec(`select set_config('request.jwt.claim.sub', '${reader}', false)`)
  await db.exec('set role authenticated')
  const created = await db.query(`select public.create_fellowship('Quiet', 'Study') as result`)
  const denied = await db.query(`
    insert into public.fellowship_members (fellowship_id, user_id, role)
    values ('${created.rows[0].result.id}', '${reader}', 'member')
  `).then(() => 'inserted', (error) => error.message)
  assert.match(String(denied), /permission denied|row-level security/i)
  await db.close()
})
