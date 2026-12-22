import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createClient } from '@supabase/supabase-js'
import { DAILY_LIMITS } from './aiCompanion.js'
import { companionDailyLimit } from './membership.js'
import { releaseUsage, reserveUsage } from './aiUsage.js'
import { BOOKS, bookByAlias } from './knowledge/books.js'
import { tokenize } from './knowledge/embed.js'
import { isFunctionStrongs, strongsFitTestament } from './knowledge/verseWords.js'
import { loadLibrary } from './knowledge/pipeline.js'
import { displayReference, parseReference, verseKey } from './knowledge/references.js'
import { commitSpend, releaseSpend, reserveSpend } from './knowledge/spend.js'
import { matchStudyRoute } from './knowledge/topics.js'
import { validateReply } from './knowledge/validate.js'

const libraryDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../data/knowledge/library')
const SPEND_HOLD_MICRO = 9000
const TRANSLATIONS = [
  ['kjv', 'King James Version'],
  ['asv', 'American Standard Version'],
  ['web', 'World English Bible'],
]

const INTRO_DAYS = [
  ['John.3.16', 'What does this verse say God did, in the words on the page?'],
  ['John.3.17', 'How does the next verse keep the focus on rescue rather than on a score?'],
  ['Rom.5.8', 'What was true about people when this love was shown?'],
  ['1John.4.9', 'Where does this letter place the sending of the Son?'],
  ['1John.4.19', 'Which love comes first in this sentence?'],
  ['John.15.13', 'What kind of love is described here, and for whom?'],
  ['Rom.8.39', 'What does this verse say cannot separate people from the love of God?'],
]

let ready

async function library() {
  if (!ready) ready = loadLibrary(libraryDir)
  return ready
}

export function studyAccess(profile) {
  const raw = String(profile?.supporter_tier || 'free')
  const tier = DAILY_LIMITS[raw] !== undefined ? raw : 'free'
  const founder = profile?.is_founding_member === true
  const member = founder || tier === 'monthly' || tier === 'lifetime'
  return { tier, founder, member, introductory: !member, companionLimit: companionDailyLimit(profile) }
}

export function isIntroductoryPassage(passage) {
  const parsed = parseReference(passage)
  return Boolean(parsed && parsed.book.osis === 'John' && parsed.chapter === 3 && parsed.verseStart === 16 && parsed.verseEnd === 16)
}

export function buildDeepStudy(source, passage) {
  const parsed = parseReference(passage)
  if (!parsed) return null
  const comparisons = []
  for (const [id, title] of TRANSLATIONS) {
    const parts = []
    for (let verse = parsed.verseStart; verse <= parsed.verseEnd; verse += 1) {
      const stored = source.verseMap.get(verseKey(id, parsed.book, parsed.chapter, verse))
      if (!stored) break
      parts.push(stored)
    }
    if (parts.length !== parsed.verseEnd - parsed.verseStart + 1) {
      if (id === 'kjv') return null
      continue
    }
    comparisons.push({
      translation: id,
      title,
      reference: displayReference(parsed.book, parsed.chapter, parsed.verseStart, parsed.verseEnd),
      text: parts.map((part) => part.text).join(' '),
      osis: parts.map((part) => part.osis),
    })
  }
  const primary = comparisons[0]
  const osis = primary.osis[0]
  return {
    ai: false,
    reference: primary.reference,
    scripture: primary,
    comparisons: comparisons.slice(1),
    context: contextNotes(source, osis, parsed.book.name),
    words: wordNotes(source, osis, primary.text),
    related: relatedNotes(source, osis),
    label: 'The verses are public-domain translations. Historical and word notes are labeled, and they are not themselves Scripture.',
  }
}

export function buildStudyPlan(source, { days = 7, focus = '', book = '', introductory = false } = {}) {
  const count = days === 14 || days === 30 ? days : 7
  const seeds = introductory ? INTRO_DAYS.map(([osis]) => osis) : chooseSeeds(source, { count, focus, book })
  if (!seeds.length) return null
  const items = []
  for (let index = 0; index < Math.min(count, seeds.length); index += 1) {
    const study = buildDeepStudy(source, referenceFromOsis(source, seeds[index]))
    if (!study) continue
    const prompt = introductory
      ? INTRO_DAYS[index][1]
      : reflectionFor(study.reference, items.length)
    items.push({
      day: items.length + 1,
      reference: study.reference,
      osis: study.scripture.osis[0],
      text: study.scripture.text,
      translation: 'kjv',
      comparisons: study.comparisons,
      context: study.context[0]?.text || `Read ${study.reference} in its chapter. This sentence is a study note, not Scripture.`,
      contextCertainty: study.context[0]?.certainty || 'interpretive',
      words: study.words.slice(0, 2),
      related: study.related.slice(0, 2),
      reflection: prompt,
      application: practiceFor(study.reference, items.length),
    })
  }
  if (!items.length) return null
  const title = introductory ? 'God so loved' : planTitle(focus, book)
  return {
    id: introductory ? 'intro-loved' : `plan-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}-${count}`,
    title,
    days: items.length,
    ai: false,
    progressLabel: 'Days opened',
    updatedAt: new Date().toISOString(),
    items,
  }
}

export async function handleStudyStudioRequest({ method, headers, body, env = process.env, adminClient, fetchImpl = fetch } = {}) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const token = bearer(headers)
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (!token || !supabaseUrl || !serviceKey) return { status: 503, body: { error: 'Study Studio is unavailable right now.' } }
  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  if (payload.notes || payload.journal || payload.notebook || payload.messages) {
    return { status: 400, body: { error: 'Notes stay with your account. They are not sent with a study request.' } }
  }
  const admin = adminClient || createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData?.user) return { status: 401, body: { error: 'Sign in to open Study Studio.' } }
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('supporter_tier, is_founding_member, companion_daily_limit, legacy_cosmetics')
    .eq('id', userData.user.id)
    .maybeSingle()
  if (profileError) return { status: 503, body: { error: 'Study Studio is unavailable right now.' } }
  const access = studyAccess(profile)
  const action = String(payload.action || 'access')
  if (action === 'access') return { status: 200, body: { access, ai: false } }
  if (/\b(niv|esv|nlt|nkjv)\b/i.test(`${payload.passage || ''} ${payload.focus || ''}`)) {
    return { status: 400, body: { error: 'That translation is not included. Study Studio uses the King James, American Standard, and World English texts.' } }
  }
  const source = await library()
  if (action === 'study') return studyResponse(source, access, payload)
  if (action === 'plan') return planResponse(source, access, payload)
  if (action === 'assist') return assistResponse({ source, access, payload, admin, userId: userData.user.id, env, fetchImpl })
  return { status: 400, body: { error: 'Choose a study, a plan, or an assisted note.' } }
}

function studyResponse(source, access, payload) {
  const passage = String(payload.passage || '').trim()
  if (!access.member && !isIntroductoryPassage(passage)) {
    return { status: 403, body: memberRequired('The introductory study is John 3:16.') }
  }
  const study = buildDeepStudy(source, passage)
  if (!study) return { status: 404, body: { error: 'That passage is not in the stored public-domain text.' } }
  return { status: 200, body: { access, study } }
}

function planResponse(source, access, payload) {
  const days = Number(payload.days) || 7
  const focus = String(payload.focus || '').trim().slice(0, 120)
  const book = String(payload.book || '').trim().slice(0, 40)
  const introductory = !access.member || payload.introductory === true
  if (!access.member && (days !== 7 || focus || book)) {
    return { status: 403, body: memberRequired('Free accounts keep the full 7-day introductory study.') }
  }
  const plan = buildStudyPlan(source, { days, focus, book, introductory })
  if (!plan) return { status: 400, body: { error: 'Name a verse, a book, or a topic such as forgiveness.' } }
  return { status: 200, body: { access, plan } }
}

async function assistResponse({ source, access, payload, admin, userId, env, fetchImpl }) {
  if (!access.member) return { status: 403, body: memberRequired('An assisted study note is part of membership.') }
  const passage = String(payload.passage || '').trim()
  const study = buildDeepStudy(source, passage)
  if (!study) return { status: 404, body: { error: 'That passage is not in the stored public-domain text.' } }
  const anthropicKey = env.ANTHROPIC_API_KEY
  if (!anthropicKey) return { status: 200, body: { access, study, assist: null, ai: false } }
  const limit = access.companionLimit || DAILY_LIMITS.free
  const usageDate = new Date().toISOString().split('T')[0]
  const usage = await reserveUsage(admin, { userId, limit, usageDate })
  if (!usage.allowed) return { status: 429, body: { error: 'Daily study limit reached.', limit, remaining: 0 } }
  if (!(await reserveSpend(SPEND_HOLD_MICRO, env))) {
    await releaseUsage(admin, userId, usageDate).catch(() => {})
    return { status: 503, body: { error: 'Study notes are paused because the staging spending limit was reached.' } }
  }
  try {
    const response = await fetchImpl('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': anthropicKey, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 400,
        system: 'Explain only the stored verse below. Quote it in straight double quotes with its reference. Call every explanation a study note. Do not speak for God. Do not invent a verse.',
        messages: [{ role: 'user', content: `${study.reference}: ${study.scripture.text}` }],
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error('provider')
    await commitSpend(data?.usage, SPEND_HOLD_MICRO, env)
    const reply = data?.content?.map((block) => block.text || '').join('\n').trim() || ''
    const validation = validateReply(source, reply)
    return {
      status: 200,
      body: {
        access,
        study,
        assist: validation.ok ? reply : `Study note: read the stored text of ${study.reference} above. A draft note was held back because a quotation did not match.`,
        ai: true,
        remaining: usage.remaining,
        limit,
      },
    }
  } catch {
    await releaseSpend(SPEND_HOLD_MICRO, env)
    await releaseUsage(admin, userId, usageDate).catch(() => {})
    return { status: 502, body: { error: 'The study note did not come back. The passage above is still saved locally.' } }
  }
}

function memberRequired(detail) {
  return { error: 'Advanced Study Studio is included with monthly and lifetime membership.', detail, code: 'member-study' }
}

function contextNotes(source, osis, bookName) {
  const verse = source.byOsis.get(osis)
  const tokens = tokenize(verse?.text || '', { expand: true }).filter((token) => token.length > 3)
  const linked = source.records.filter((record) => Array.isArray(record.osis) && record.osis.includes(osis))
  const named = source.records.filter((record) => record.certainty === 'historical' && String(record.title || '').toLowerCase() === bookName.toLowerCase())
  const seen = new Set()
  const notes = []
  for (const record of [...linked, ...named]) {
    if (seen.has(record.id)) continue
    if (!contextFitsVerse(record, osis, tokens)) continue
    seen.add(record.id)
    const text = cleanStudyText(record.body)
    if (text.length < 40) continue
    notes.push({
      title: cleanStudyText(record.title),
      certainty: record.certainty,
      text: text.slice(0, 500),
    })
    if (notes.length === 3) break
  }
  return notes
}

function contextFitsVerse(record, osis, tokens) {
  const title = String(record.title || '')
  const body = cleanStudyText(record.body)
  if (titleNamesOtherBook(title, osis)) return false
  if (record.kind === 'commentary') return Array.isArray(record.osis) && record.osis.includes(osis)
  const hay = `${title} ${body}`.toLowerCase()
  if (tokens.some((token) => hay.includes(token))) return true
  const chapter = osis.split('.').slice(0, 2).join(' ')
  return hay.includes(osis.toLowerCase()) || hay.includes(chapter.toLowerCase())
}

function titleNamesOtherBook(title, osis) {
  const current = String(osis || '').split('.')[0]
  const lower = String(title || '').toLowerCase()
  const books = [...BOOKS].sort((a, b) => b.name.length - a.name.length)
  for (const book of books) {
    if (book.osis === current) continue
    if (lower.includes(book.name.toLowerCase())) return true
  }
  return false
}

function wordNotes(source, osis, text) {
  const mapped = source.verseWords instanceof Map ? source.verseWords.get(osis) || [] : source.verseWords?.[osis] || []
  if (!mapped.length) return []
  const tokens = new Set(tokenize(text, { expand: true }).filter((token) => token.length > 2))
  const ranked = []
  for (const row of mapped) {
    const id = row.id || row
    if (!strongsFitTestament(id, osis) || isFunctionStrongs(id)) continue
    const entry = source.lexiconById?.get(id) || source.lexicon.find((item) => item.id === id)
    if (!entry) continue
    const glossTokens = tokenize(`${row.gloss || ''} ${entry.gloss || ''}`, { expand: true })
    const score = glossTokens.some((token) => tokens.has(token)) ? 2 : 1
    ranked.push({
      score,
      id,
      certainty: 'lexical',
      text: cleanStudyText(entry.text || entry.gloss).slice(0, 240),
    })
  }
  ranked.sort((a, b) => b.score - a.score)
  return ranked.slice(0, 3).map(({ score, ...note }) => note)
}

function relatedNotes(source, osis) {
  const verse = source.byOsis.get(osis)
  const tokens = tokenize(verse?.text || '', { expand: true }).filter((token) => token.length > 3)
  const book = String(osis || '').split('.')[0]
  const links = source.crossRefs instanceof Map ? source.crossRefs.get(osis) || [] : source.crossRefs?.[osis] || []
  const related = []
  for (const target of links) {
    const stored = source.byOsis.get(target)
    if (!stored) continue
    const otherTokens = tokenize(stored.text, { expand: true })
    const sharesWord = tokens.some((token) => otherTokens.includes(token) || stored.text.toLowerCase().includes(token))
    const sameBook = stored.osis.split('.')[0] === book
    if (!sharesWord && !sameBook) continue
    related.push({
      reference: stored.reference,
      text: stored.text,
      osis: stored.osis,
      translation: 'kjv',
    })
    if (related.length === 5) break
  }
  return related
}

const REFLECTIONS = [
  (ref) => `What does ${ref} say in its own words?`,
  (ref) => `Who is speaking, and who is being addressed, in ${ref}?`,
  (ref) => `What comes just before and after ${ref}?`,
  (ref) => `Which phrase in ${ref} is hardest to rush past?`,
  (ref) => `How does ${ref} sit beside the related passage, if one is listed?`,
  (ref) => `What does ${ref} show, and what does it leave unsaid?`,
  (ref) => `Where would you pause if you read ${ref} aloud?`,
  (ref) => `What could you carry from ${ref} into today without turning it into a score?`,
]

const PRACTICES = [
  (ref) => `Copy one sentence from ${ref} into your notebook.`,
  (ref) => `Pray the wording of ${ref} back in your own words.`,
  (ref) => `Tell the setting of ${ref} to yourself in one plain sentence.`,
  (ref) => `Read ${ref} once more before the day ends.`,
]

function reflectionFor(reference, index) {
  return REFLECTIONS[index % REFLECTIONS.length](reference)
}

function practiceFor(reference, index) {
  return PRACTICES[index % PRACTICES.length](reference)
}

function chooseSeeds(source, { count, focus, book }) {
  const parsed = parseReference(focus)
  if (parsed) return expandPassage(source, parsed, count)
  const named = bookByAlias(book || focus)
  if (named) return spreadBook(source, named, count)
  const route = matchStudyRoute(focus)
  if (route) {
    const record = source.records.find((row) => row.id === route.recordId)
    const seeds = [...(record?.osis || [])]
    while (seeds.length < count && seeds.length) {
      const more = relatedNotes(source, seeds[seeds.length - 1]).map((verse) => verse.osis)
      const next = more.find((osis) => !seeds.includes(osis))
      if (!next) break
      seeds.push(next)
    }
    return seeds.slice(0, count)
  }
  return []
}

function spreadBook(source, book, count) {
  const seeds = []
  for (let chapter = 1; chapter <= 150 && seeds.length < count; chapter += 1) {
    for (const verse of [1, 8, 16]) {
      const stored = source.byOsis.get(`${book.osis}.${chapter}.${verse}`)
      if (stored && !seeds.includes(stored.osis)) seeds.push(stored.osis)
      if (seeds.length >= count) break
    }
  }
  return seeds
}

function expandPassage(source, parsed, count) {
  const start = `${parsed.book.osis}.${parsed.chapter}.${parsed.verseStart}`
  if (!source.byOsis.get(start)) return []
  const seeds = [start]
  for (const related of relatedNotes(source, start)) {
    if (seeds.length >= count) break
    if (!seeds.includes(related.osis)) seeds.push(related.osis)
  }
  if (seeds.length >= count) return seeds.slice(0, count)
  for (const osis of spreadBook(source, parsed.book, count)) {
    if (seeds.length >= count) break
    if (!seeds.includes(osis)) seeds.push(osis)
  }
  return seeds
}

function walkFrom(source, book, chapter, verse, count) {
  const seeds = []
  let currentChapter = chapter
  let currentVerse = verse
  while (seeds.length < count && currentChapter < chapter + 8) {
    const stored = source.byOsis.get(`${book.osis}.${currentChapter}.${currentVerse}`)
    if (!stored) {
      currentChapter += 1
      currentVerse = 1
      continue
    }
    seeds.push(stored.osis)
    currentVerse += 1
  }
  return seeds
}

function referenceFromOsis(source, osis) {
  return source.byOsis.get(osis)?.reference || ''
}

function planTitle(focus, book) {
  const raw = book || focus || 'Scripture'
  const clean = raw.replace(/[^\p{L}\p{M}\p{N} :'-]/gu, '').trim()
  return clean.slice(0, 60) || 'Scripture'
}

function cleanStudyText(value) {
  return String(value || '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\b[a-z\d-]+=("[^"]*"|'[^']*')>?/gi, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function bearer(headers = {}) {
  const raw = headers.authorization || headers.Authorization || ''
  const match = /^Bearer\s+(\S+)$/i.exec(String(raw))
  return match?.[1] || ''
}
