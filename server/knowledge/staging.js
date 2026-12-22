import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createPublicCache } from './cache.js'
import { createIndex, relatedPassages } from './search.js'
import { loadLibrary } from './pipeline.js'
import { matchStudyRoute } from './topics.js'
import { validateReply } from './validate.js'

const libraryDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/library')

let ready
const publicCache = createPublicCache()

const STUDY_GUIDE = `Study with the verified library below.
Quote Scripture only from rows marked scripture, and only in the stored wording. Cite the reference after a quotation.
Rows marked historical describe places, people, culture, or language. They are not the text of Scripture.
Rows marked interpretive are commentary or a study pointer. Call them an interpretation.
Rows marked disputed must be described as disputed. Do not settle the dispute.
Rows marked lexical are word-study glosses, not a modern lexicon and not a translation.
When a cross-reference row is present, you may connect the Old and New Testament passages by name.
Use earlier questions only to understand a follow-up, then answer the latest question.
Be warm and plain. Do not say that God told you, and do not speak for God.
For fear, grief, anxiety, anger, shame, loneliness, or hopelessness, be gentle. Say you are not a pastor, counselor, doctor, or emergency service.
If a row is marked disputed, say that Christians disagree and do not settle it.
If the library has no verified passage, say so. Never invent a verse.`

export function stagingKnowledgeEnabled(env = process.env) {
  if (String(env.KNOWLEDGE_RETRIEVAL || '') !== 'staging') return false
  if (String(env.NODE_ENV || '') === 'production') return false
  if (String(env.VERCEL_ENV || '') === 'production') return false
  if (String(env.CONTEXT || '') === 'production') return false
  return true
}

async function engine() {
  if (!ready) {
    ready = loadLibrary(libraryDir).then((library) => ({ library, index: createIndex(library) }))
  }
  return ready
}

export async function groundSystemPrompt(system, question, history = []) {
  const { library, index } = await engine()
  const earlier = (Array.isArray(history) ? history : [])
    .filter((message) => message?.role === 'user' && typeof message.content === 'string')
    .map((message) => message.content.trim())
    .filter(Boolean)
  const latest = String(question || earlier.at(-1) || '').trim()
  const prior = earlier.filter((item) => item !== latest).slice(-2)
  const found = index.search([latest, ...prior].filter(Boolean).join('\n'), 6)
  const seed = found.hits.find((hit) => typeof hit.osis === 'string')
  const connected = seed && /testament|fulfill|connect|follow|where else/i.test(latest)
    ? relatedPassages(library, seed.osis, 3)
    : []
  const seen = new Set(found.hits.map((hit) => hit.id))
  const hits = [...found.hits, ...connected.filter((hit) => !seen.has(hit.id))].slice(0, 8)
  let cached = false
  if (!prior.length) {
    try {
      cached = Boolean(publicCache.get({ question: latest }, library.version))
    } catch {
      cached = false
    }
    if (!cached) {
      try {
        publicCache.set({ question: latest }, library.version, { hits })
      } catch {
        cached = false
      }
    }
  }
  const block = hits.map((hit) => `[${hit.certainty}] ${hit.reference}: ${String(hit.text || '').slice(0, 500)}`).join('\n')
  return {
    enabled: true,
    library,
    hits,
    cached,
    system: `${system}

${STUDY_GUIDE}
${block}`,
  }
}

const PASTORAL_BOUNDARY = 'This is a study companion. It is not a pastor, counselor, doctor, or emergency service, and it does not speak for God.'
const DISPUTED_BOUNDARY = 'Christians disagree about this, and the library does not settle the dispute.'

export function deliverReply(library, reply, hits, question = '') {
  let text = String(reply || '').trim()
  let replaced = false
  let validation = validateReply(library, text)
  if (!validation.ok) {
    text = safeFromHits(hits)
    replaced = true
    validation = validateReply(library, text)
  }
  const bounded = applyBoundaries(text, hits, question)
  if (bounded !== text) {
    text = bounded
    validation = validateReply(library, text)
  }
  return { reply: text, validation, replaced }
}

function safeFromHits(hits) {
  const note = (hits || []).find((hit) => hit.pinned && hit.certainty !== 'scripture')
    || (hits || []).find((hit) => hit.certainty === 'disputed' || hit.certainty === 'interpretive')
  const verses = (hits || []).filter((hit) => hit.pinned && hit.certainty === 'scripture').slice(0, 3)
  const quotes = verses.map((verse) => `"${verse.text}" ${verse.reference}`)
  const study = note ? `Study note: ${String(note.text || '').replace(/"/g, '')}` : ''
  if (!quotes.length && !study) {
    return 'The library does not contain a verified passage for that question, so no verse is quoted.'
  }
  return [...quotes, study].filter(Boolean).join('\n\n')
}

function applyBoundaries(text, hits, question) {
  let next = text
  const route = matchStudyRoute(question)
  const personal = route?.recordId?.startsWith('heart-')
    || /anxious|anxiety|worry|afraid|fear|griev|mourn|angry|anger|furious|shame|ashamed|lonely|alone|weary|hopeless|tempt/i.test(question)
    || (hits || []).some((hit) => hit.kind === 'pastoral')
  const disputed = route?.recordId?.startsWith('dispute-')
    || (hits || []).some((hit) => hit.certainty === 'disputed')
  if (personal && !/pastor|counselor|doctor|emergency/.test(next.toLowerCase())) {
    next = `${next}\n\n${PASTORAL_BOUNDARY}`
  }
  if (disputed && !/disput|disagree|not agree|do not agree/.test(next.toLowerCase())) {
    next = `${next}\n\n${DISPUTED_BOUNDARY}`
  }
  return next
}
