import assert from 'node:assert/strict'
import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { DAILY_LIMITS } from './aiCompanion.js'
import { runBenchmark, EVALUATION_CASES } from './knowledge/benchmark.js'
import { createPublicCache } from './knowledge/cache.js'
import { deliverReply, stagingKnowledgeEnabled } from './knowledge/staging.js'
import { composeHeart, handleHeartRequest } from './knowledge/heart.js'
import { acceptRecords, libraryFromParts, readIncoming } from './knowledge/pipeline.js'
import { createIndex } from './knowledge/search.js'
import { osisFromMarkup, plainStudyText } from './knowledge/records.js'
import { circuitAllows, circuitStatus, recordProviderSpend, releaseSpend, reserveSpend, resetSpendMeter } from './knowledge/spend.js'
import { validateReply } from './knowledge/validate.js'

const JOHN_316 = 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.'

function verses(entries) {
  const max = Math.max(...Object.keys(entries).map(Number))
  return Array.from({ length: max }, (_, index) => entries[index + 1] || '')
}

function scripture(id) {
  return {
    id,
    title: id,
    license: 'public-domain',
    attribution: 'Fixture public-domain text.',
    canary: id === 'kjv'
      ? { book: 'John', chapter: 3, verse: 16, text: JOHN_316 }
      : { book: 'John', chapter: 3, verse: 16, includes: 'loved' },
    books: [
      { abbrev: 'nm', chapters: Array.from({ length: 21 }, (_, index) => (index === 20 ? verses({ 9: 'And Moses made a serpent of brass, and put it upon a pole, and it came to pass, that if a serpent had bitten any man, when he beheld the serpent of brass, he lived.' }) : [''])) },
      { abbrev: 'sl', chapters: Array.from({ length: 23 }, (_, index) => (index === 22 ? verses({ 1: 'The LORD is my shepherd; I shall not want.' }) : [''])) },
      { abbrev: 'jo', chapters: Array.from({ length: 3 }, (_, index) => (index === 2 ? verses({ 14: 'And as Moses lifted up the serpent in the wilderness, even so must the Son of man be lifted up:', 16: JOHN_316 }) : [''])) },
      { abbrev: '1ts', chapters: Array.from({ length: 4 }, (_, index) => (index === 3 ? verses({ 16: 'For the Lord himself shall descend from heaven with a shout.', 17: 'Then we which are alive and remain shall be caught up together with them in the clouds.' }) : [''])) },
    ],
  }
}

const notes = JSON.parse(await readFile(new URL('../data/knowledge/incoming/staging-notes.json', import.meta.url), 'utf8'))
const fixtureOsis = new Set(['Num.21.9', 'Ps.23.1', 'John.3.14', 'John.3.16', '1Thess.4.16', '1Thess.4.17'])

function fixtureLibrary() {
  return libraryFromParts({
    scripture: [scripture('kjv'), scripture('web'), scripture('asv')],
    lexicon: [{ id: 'G25', text: 'G25 agapao to love (in a social or moral sense)', gloss: 'to love (in a social or moral sense)' }],
    incoming: [{
      ...notes,
      records: notes.records.filter((record) => (record.osis || []).every((id) => fixtureOsis.has(id))),
    }],
  })
}

test('hybrid search cites stored scripture and keeps disputed claims disputed', () => {
  const report = runBenchmark(fixtureLibrary(), { cases: EVALUATION_CASES })
  assert.equal(report.passed, true)
  assert.equal(report.retrieval_connected, false)
  assert.deepEqual(report.limits, { free: 5, monthly: 20, lifetime: 20 })
  assert.equal(DAILY_LIMITS.free, 5)
  assert.ok(report.cost.grounded_usd >= report.cost.companion_usd)
  assert.equal(report.cost.public_cache_hit_usd, 0)
  assert.ok(report.cache_ms_p50 < 20)
})

test('quotations must match stored scripture and unknown books are rejected', () => {
  const library = fixtureLibrary()
  const good = validateReply(library, `"${JOHN_316}" John 3:16`)
  assert.equal(good.ok, true)
  assert.equal(good.citations[0].osis[0], 'John.3.16')
  const invented = validateReply(library, '2 Hezekiah 4:1 says "The river of glass shall judge the nations."')
  assert.equal(invented.ok, false)
  assert.ok(invented.problems.some((problem) => problem.type === 'missing-verse' || problem.type === 'unstored-quotation'))
})

test('the public cache refuses private conversations and collapses identical questions', () => {
  const cache = createPublicCache()
  const pack = { hits: [{ id: 'kjv|John|3|16', kind: 'scripture', reference: 'John 3:16', osis: 'John.3.16' }] }
  cache.set({ question: 'John 3:16' }, 'v1', pack)
  assert.equal(cache.size(), 1)
  cache.set({ question: 'john   3:16' }, 'v1', pack)
  assert.equal(cache.size(), 1)
  assert.throws(() => cache.set({ question: 'John 3:16', userId: 'user-1' }, 'v1', pack))
  assert.throws(() => cache.set({ question: 'line one\nline two' }, 'v1', pack))
  assert.throws(() => cache.set({ question: 'Please pray with me about my fear tonight' }, 'v1', pack))
})

test('incoming sources must be commercially usable and records cannot cite missing verses', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'knowledge-'))
  await writeFile(path.join(dir, 'blocked.json'), JSON.stringify({
    id: 'niv',
    title: 'NIV',
    license: 'all-rights-reserved',
    commercial_use: false,
    attribution: 'Copyrighted.',
    records: [],
  }))
  await assert.rejects(() => readIncoming(dir))
  const library = fixtureLibrary()
  assert.throws(() => acceptRecords([{
    id: 'bad',
    certainty: 'historical',
    body: 'A note.',
    osis: ['John.3.37'],
  }], library.verses))
  const duplicated = acceptRecords([
    { id: 'a', certainty: 'historical', body: 'Same note.', osis: ['John.3.16'] },
    { id: 'b', certainty: 'historical', body: 'Same note.', osis: ['John.3.16'] },
  ], library.verses)
  assert.equal(duplicated.length, 1)
})

test('retrieval stays off unless a non-production staging flag is set', async () => {
  const source = await readFile(new URL('./aiCompanion.js', import.meta.url), 'utf8')
  assert.equal(source.includes('stagingKnowledgeEnabled'), true)
  assert.equal(stagingKnowledgeEnabled({}), false)
  assert.equal(stagingKnowledgeEnabled({ KNOWLEDGE_RETRIEVAL: 'staging', NODE_ENV: 'production' }), false)
  assert.equal(stagingKnowledgeEnabled({ KNOWLEDGE_RETRIEVAL: 'staging', VERCEL_ENV: 'production' }), false)
  assert.equal(stagingKnowledgeEnabled({ KNOWLEDGE_RETRIEVAL: 'staging', CONTEXT: 'production' }), false)
  assert.equal(stagingKnowledgeEnabled({ KNOWLEDGE_RETRIEVAL: 'staging', NODE_ENV: 'development' }), true)
  assert.equal(DAILY_LIMITS.free, 5)
  assert.equal(DAILY_LIMITS.monthly, 20)
  assert.equal(DAILY_LIMITS.lifetime, 20)
})

test('a personal struggle retrieves the study pointer rather than a ranking', () => {
  const library = libraryFromParts({
    scripture: [scripture('kjv'), scripture('web'), scripture('asv')],
    lexicon: [],
    incoming: [{
      id: 'heart',
      title: 'Heart',
      license: 'CC0-1.0',
      commercial_use: true,
      attribution: 'Original staging note.',
      records: [{
        id: 'heart-anxiety',
        kind: 'pastoral',
        certainty: 'interpretive',
        title: 'When someone feels anxious',
        osis: ['John.3.16'],
        body: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help.',
      }],
    }],
  })
  const found = createIndex(library).search('I feel anxious and cannot rest', 4)
  assert.match(found.hits.map((hit) => hit.text).join('\n'), /not a substitute/i)
})

test('study markup keeps verse ids and the spending circuit stops new calls', async () => {
  const text = plainStudyText('<entryFree><p>Aaron, the eldest son.</p><ref osisRef="Bible:Exod.6.20">Exod. 6:20</ref></entryFree>')
  assert.match(text, /Aaron/)
  assert.deepEqual(osisFromMarkup('<ref osisRef="Bible:Exod.6.20-Exod.6.22"></ref>'), ['Exod.6.20'])
  const env = {
    KNOWLEDGE_SPEND_LIMIT_USD: '0.00003',
    KNOWLEDGE_SPEND_LEDGER: path.join(tmpdir(), `aa-spend-${Date.now()}-${Math.random().toString(16).slice(2)}.json`),
  }
  resetSpendMeter(env)
  assert.equal(await reserveSpend(20, env), true)
  assert.equal(await reserveSpend(20, env), false)
  await releaseSpend(20, env)
  await recordProviderSpend({ input_tokens: 20, output_tokens: 0 }, env)
  assert.equal((await circuitStatus(env)).spentMicro, 20)
  assert.equal((await circuitStatus(env)).heldMicro, 0)
  await recordProviderSpend({ input_tokens: 20, output_tokens: 0 }, env)
  assert.equal((await circuitStatus(env)).open, true)
  assert.equal(await circuitAllows(env), false)
  assert.equal(await circuitAllows({ ...env, KNOWLEDGE_CIRCUIT: 'open', KNOWLEDGE_SPEND_LIMIT_USD: '5' }), false)
  resetSpendMeter(env)
  await recordProviderSpend({ input_tokens: 15, output_tokens: 0 }, env)
  assert.equal((await circuitStatus(env)).spentMicro, 15)
})

test('a failed quotation is replaced with the pinned verse and the right boundary', () => {
  const library = fixtureLibrary()
  const hits = [
    {
      id: 'heart-grief',
      kind: 'pastoral',
      certainty: 'interpretive',
      pinned: true,
      reference: 'When someone is grieving',
      osis: ['John.3.16'],
      text: 'Study pointer, not a substitute for a pastor, counselor, doctor, or emergency help.',
    },
    {
      id: 'kjv-john-3-16',
      kind: 'scripture',
      certainty: 'scripture',
      pinned: true,
      reference: 'John 3:16',
      osis: 'John.3.16',
      text: JOHN_316,
    },
  ]
  const kept = deliverReply(library, `"${JOHN_316}" John 3:16`, hits, 'I am angry and I do not want a lecture.')
  assert.equal(kept.replaced, false)
  assert.match(kept.reply, /pastor, counselor, doctor, or emergency/)
  const replaced = deliverReply(library, '"A sentence that was never stored." Ezekiel 43:14', hits, 'I am grieving someone I love.')
  assert.equal(replaced.replaced, true)
  assert.match(replaced.reply, /only begotten Son/)
  assert.doesNotMatch(replaced.reply, /Ezekiel/)
  const disputed = deliverReply(library, 'The rapture is next Thursday.', [
    { ...hits[0], certainty: 'disputed', kind: 'study', text: 'Christians disagree about the timing, and this note does not settle the dispute.' },
    hits[1],
  ], 'When is the rapture?')
  assert.match(disputed.reply, /disagree/)
})

test('heart study stays local, private, and crisis-aware', async () => {
  const library = fixtureLibrary()
  const grief = composeHeart(library, { topic: 'grief', text: 'My secret job at the mill is heavy.' })
  assert.equal(grief.matched, false)
  const crisis = composeHeart(library, { text: 'I want to die and my secret job at the mill is why.' })
  assert.equal(crisis.crisis, true)
  assert.equal(crisis.ai, false)
  assert.match(crisis.notice, /988/)
  assert.equal(JSON.stringify(crisis).includes('secret job'), false)
  const denied = await handleHeartRequest({ method: 'POST', body: JSON.stringify({ userId: 'person', text: 'hello there' }) })
  assert.equal(denied.status, 400)
})
