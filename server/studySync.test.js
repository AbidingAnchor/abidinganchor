import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { handleAccountExport } from './accountCenter.js'
import { handleStudySync } from './studySync.js'
import { mergeDocuments } from '../src/utils/studyNotebook.js'

const env = { SUPABASE_URL: 'http://staging.example', SUPABASE_SERVICE_KEY: 'service' }
const owner = '11111111-1111-4111-8111-111111111111'
const other = '22222222-2222-4222-8222-222222222222'

function memoryAdmin(store, userId) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: userId } }, error: null }) },
    from(table) {
      const rows = store[table] || (store[table] = [])
      const filters = []
      const matches = () => rows.filter((row) => filters.every(([column, value]) => row[column] === value))
      const api = {
        select() { return api },
        eq(column, value) { filters.push([column, value]); return api },
        limit() { return Promise.resolve({ data: matches(), error: null }) },
        maybeSingle: async () => ({ data: matches()[0] || null, error: null }),
        insert(row) {
          rows.push({ id: `row-${rows.length + 1}`, ...row })
          return Promise.resolve({ error: null })
        },
        upsert(row) {
          const index = rows.findIndex((item) => item.user_id === row.user_id)
          if (index >= 0) rows[index] = { ...rows[index], ...row }
          else rows.push({ id: `row-${rows.length + 1}`, ...row })
          return Promise.resolve({ error: null })
        },
        delete() {
          return {
            eq(column, value) {
              filters.push([column, value])
              return {
                eq(column2, value2) {
                  filters.push([column2, value2])
                  store[table] = rows.filter((row) => !filters.every(([key, item]) => row[key] === item))
                  return Promise.resolve({ error: null })
                },
              }
            },
          }
        },
        update(patch) {
          return {
            eq(column, value) {
              filters.push([column, value])
              return {
                eq(column2, value2) {
                  filters.push([column2, value2])
                  for (const row of matches()) Object.assign(row, patch)
                  return Promise.resolve({ error: null })
                },
              }
            },
          }
        },
      }
      return api
    },
  }
}

test('a local notebook is kept and merged into the owner account', async () => {
  const store = { study_notebooks: [], journal_entries: [] }
  const admin = memoryAdmin(store, owner)
  const local = mergeDocuments(
    { notebooks: [{ id: 'note-1', topic: 'Hope', reference: 'John 3:16', text: 'For God so loved', note: 'private', savedAt: '2026-12-18T12:00:00.000Z' }], plans: [], opened: { 'intro-loved': [1] }, history: [] },
    {},
  )
  const pushed = await handleStudySync({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'push', document: local },
    env,
    adminClient: admin,
  })
  assert.equal(pushed.status, 200)
  assert.equal(store.study_notebooks[0].user_id, owner)
  assert.equal(store.journal_entries.length, 0)
  const otherAdmin = memoryAdmin(store, other)
  const hidden = await handleStudySync({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'pull' },
    env,
    adminClient: otherAdmin,
  })
  assert.equal(hidden.body.document.notebooks.length, 0)
  const own = await handleStudySync({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'pull' },
    env,
    adminClient: admin,
  })
  assert.equal(own.body.document.notebooks[0].note, 'private')
})

test('private notes are refused and an expired membership can still export them', async () => {
  const store = {
    journal_entries: [{
      id: 'journal-1',
      user_id: owner,
      entry_type: 'Reflection',
      content: 'A genuine reflection.',
    }],
    study_notebooks: [{
      user_id: owner,
      document: { notebooks: [{ id: 'note-1', note: 'kept' }], plans: [], opened: {}, history: [] },
    }],
  }
  const refused = await handleStudySync({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'push', document: {}, messages: ['private'] },
    env,
    adminClient: memoryAdmin(store, owner),
  })
  assert.equal(refused.status, 400)
  const exported = await handleAccountExport({
    method: 'POST',
    headers: {},
    env,
    authorize: async () => ({
      user: { id: owner, email: 'reader@example.com' },
      admin: {
        from(table) {
          const filters = []
          const rows = store[table] || []
          const api = {
            select() { return api },
            eq(column, value) { filters.push([column, value]); return api },
            maybeSingle: async () => ({
              data: table === 'profiles'
                ? { id: owner, supporter_tier: 'free' }
                : (rows.filter((row) => filters.every(([column, value]) => row[column] === value))[0] || null),
              error: null,
            }),
            then: (resolve) => resolve({
              data: rows.filter((row) => filters.every(([column, value]) => row[column] === value)),
              error: null,
            }),
          }
          return api
        },
      },
    }),
  })
  assert.equal(exported.status, 200)
  assert.equal(exported.body.journal.length, 1)
  assert.equal(exported.body.journal[0].content, 'A genuine reflection.')
  assert.equal(exported.body.study_studio.notebooks[0].note, 'kept')
})

test('study notebooks stay visible only to the owner under row security', async () => {
  const db = new PGlite()
  await db.exec(readFileSync(new URL('../scripts/isolated/bootstrap.sql', import.meta.url), 'utf8'))
  await db.exec(`
    create table public.study_notebooks (
      user_id uuid primary key,
      document jsonb not null
    );
    alter table public.study_notebooks enable row level security;
    create policy study_notebooks_select_own on public.study_notebooks
      for select to authenticated using (auth.uid() = user_id);
    grant select on public.study_notebooks to authenticated;
    insert into auth.users (id, email) values
      ('${owner}', 'owner@example.com'),
      ('${other}', 'other@example.com');
    insert into public.study_notebooks (user_id, document)
      values ('${owner}', '{"notebooks":[]}');
  `)
  await db.exec(`select set_config('request.jwt.claim.sub', '${other}', false)`)
  await db.exec('set role authenticated')
  const hidden = await db.query('select count(*)::int as count from public.study_notebooks')
  assert.equal(hidden.rows[0].count, 0)
  await db.exec(`select set_config('request.jwt.claim.sub', '${owner}', false)`)
  const own = await db.query('select count(*)::int as count from public.study_notebooks')
  assert.equal(own.rows[0].count, 1)
})
