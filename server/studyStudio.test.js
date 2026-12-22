import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { DAILY_LIMITS } from './aiCompanion.js'
import { circuitStatus } from './knowledge/spend.js'
import { loadLibrary } from './knowledge/pipeline.js'
import { validateReply } from './knowledge/validate.js'
import { buildDeepStudy, buildStudyPlan, handleStudyStudioRequest, studyAccess } from './studyStudio.js'
import { openDay, readStudio, saveBookmark, savePlan, writeStudio } from '../src/utils/studyNotebook.js'

const library = await loadLibrary(fileURLToPath(new URL('../data/knowledge/library/', import.meta.url)))
const ledger = path.join(mkdtempSync(path.join(tmpdir(), 'study-')), 'spend.json')
const env = { KNOWLEDGE_SPEND_LEDGER: ledger, KNOWLEDGE_SPEND_LIMIT_USD: '1', ANTHROPIC_API_KEY: 'test-key', SUPABASE_URL: 'http://staging.example', SUPABASE_SERVICE_KEY: 'service' }

test('membership gates keep existing tiers and open Study Studio for members and founders', () => {
  assert.deepEqual(DAILY_LIMITS, { free: 5, monthly: 20, lifetime: 20 })
  assert.equal(studyAccess({ supporter_tier: 'free' }).member, false)
  assert.equal(studyAccess({ supporter_tier: 'monthly' }).member, true)
  assert.equal(studyAccess({ supporter_tier: 'lifetime' }).member, true)
  assert.equal(studyAccess({ supporter_tier: 'free', is_founding_member: true }).member, true)
  assert.equal(studyAccess({ supporter_tier: 'monthly', is_founding_member: true }).founder, true)
})

test('the introductory study quotes stored text and labels the other rows', () => {
  const study = buildDeepStudy(library, 'John 3:16')
  assert.equal(study.scripture.translation, 'kjv')
  assert.match(study.scripture.text, /only begotten Son/)
  assert.equal(study.comparisons.length, 2)
  assert.ok(study.words.every((word) => word.certainty === 'lexical'))
  assert.ok(study.words.every((word) => word.id.startsWith('G')))
  assert.equal(study.words.some((word) => word.id.startsWith('H')), false)
  assert.match(study.label, /not themselves Scripture/)
  assert.equal(study.context.some((row) => row.text.includes('n="')), false)
  const plan = buildStudyPlan(library, { introductory: true })
  assert.equal(plan.days, 7)
  assert.equal(plan.ai, false)
  assert.equal(plan.progressLabel, 'Days opened')
  for (const item of plan.items) {
    assert.equal(validateReply(library, `"${item.text}" ${item.reference}`).ok, true)
  }
  const memberPlan = buildStudyPlan(library, { days: 14, book: 'John' })
  assert.equal(memberPlan.items.length, 14)
  assert.equal(new Set(memberPlan.items.map((item) => item.osis)).size, 14)
  assert.notEqual(memberPlan.items[0].reflection, memberPlan.items[1].reflection)
  assert.notEqual(memberPlan.items[0].application, memberPlan.items[1].application)
})

test('word studies use verse mappings and omit unrelated Hebrew notes', () => {
  const john = buildDeepStudy(library, 'John 15:13')
  assert.match(john.scripture.text, /lay down his life for his friends/)
  assert.ok(john.words.length > 0)
  assert.ok(john.words.every((word) => word.id.startsWith('G')))
  assert.equal(john.words.some((word) => /H325|Ahasuerus|Achashverosh|Hebrew/i.test(`${word.id} ${word.text}`)), false)
  assert.ok(john.words.some((word) => word.id === 'G26' || /love/i.test(word.text)))
  assert.ok(john.related.every((row) => /love|life|shepherd|friend/i.test(`${row.reference} ${row.text}`)))
  const genesis = buildDeepStudy(library, 'Genesis 1:1')
  assert.ok(genesis.words.every((word) => word.id.startsWith('H')))
  assert.ok(genesis.words.some((word) => word.id === 'H7225' || word.id === 'H1254' || word.id === 'H430'))
  assert.equal(genesis.context.some((row) => /Titus/i.test(row.title)), false)
  const unmapped = buildDeepStudy({
    ...library,
    verseWords: new Map(),
  }, 'John 15:13')
  assert.deepEqual(unmapped.words, [])
})

test('free, monthly, lifetime, and founder requests are enforced on the server', async () => {
  const intro = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'study', passage: 'John 3:16' },
    env,
    adminClient: admin({ supporter_tier: 'free' }),
  })
  assert.equal(intro.status, 200)
  assert.match(intro.body.study.scripture.text, /loved/)
  const advanced = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'study', passage: 'Romans 8:28' },
    env,
    adminClient: admin({ supporter_tier: 'free' }),
  })
  assert.equal(advanced.status, 403)
  const monthly = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'plan', days: 14, book: 'John' },
    env,
    adminClient: admin({ supporter_tier: 'monthly' }),
  })
  assert.equal(monthly.status, 200)
  assert.equal(monthly.body.plan.days, 14)
  const lifetime = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'study', passage: 'Romans 8:28' },
    env,
    adminClient: admin({ supporter_tier: 'lifetime' }),
  })
  assert.equal(lifetime.status, 200)
  const founder = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'plan', days: 30, focus: 'forgiveness' },
    env,
    adminClient: admin({ supporter_tier: 'free', is_founding_member: true }),
  })
  assert.equal(founder.status, 200)
  assert.equal(founder.body.plan.ai, false)
  const notes = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'study', passage: 'John 3:16', notes: 'private' },
    env,
    adminClient: admin({ supporter_tier: 'lifetime' }),
  })
  assert.equal(notes.status, 400)
})

test('an assisted note spends from the shared meter and a notebook reopens locally', async () => {
  const verse = buildDeepStudy(library, 'John 3:16')
  const result = await handleStudyStudioRequest({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { action: 'assist', passage: 'John 3:16' },
    env,
    adminClient: admin({ supporter_tier: 'monthly' }),
    fetchImpl: async () => ({
      ok: true,
      json: async () => ({
        usage: { input_tokens: 120, output_tokens: 40 },
        content: [{ text: `"${verse.scripture.text}" John 3:16\n\nStudy note: the verse states what God gave.` }],
      }),
    }),
  })
  assert.equal(result.status, 200)
  assert.equal(result.body.ai, true)
  assert.match(result.body.assist, /Study note/)
  assert.equal((await circuitStatus(env)).spentMicro, 120 + 200)
  const saved = savePlan({ notebooks: [], plans: [], opened: {} }, buildStudyPlan(library, { introductory: true }))
  const marked = openDay(saveBookmark(saved, { topic: 'Love', reference: 'John 3:16', text: verse.scripture.text, note: 'Only on this device' }), 'intro-loved', 1)
  const memory = {
    getItem(key) { return this.values.get(key) || null },
    setItem(key, value) { this.values.set(key, value) },
    values: new Map(),
  }
  writeStudio(memory, 'user-1', marked)
  const again = readStudio(memory, 'user-1')
  assert.equal(again.notebooks[0].note, 'Only on this device')
  assert.deepEqual(again.opened['intro-loved'], [1])
  assert.equal(again.plans[0].ai, false)
})

function admin(profile) {
  return {
    auth: { getUser: async () => ({ data: { user: { id: 'user-1' } }, error: null }) },
    from() {
      return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }) }) }
    },
    rpc: async () => ({ data: { allowed: true, count: 1, remaining: 4 }, error: null }),
  }
}
