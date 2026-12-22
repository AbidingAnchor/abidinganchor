import { cosine, embedText, tokenize } from './embed.js'
import { displayReference, findReferences, osisId, parseReference, verseKey } from './references.js'
import { matchStudyRoute } from './topics.js'

const K1 = 1.2
const B = 0.75
const RRF_K = 60

function average(values) {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

export function createIndex(library) {
  const docs = []
  for (const verse of library.verses) {
    if (verse.translation !== 'kjv') continue
    docs.push({
      id: verse.key,
      kind: 'scripture',
      certainty: 'scripture',
      translation: 'kjv',
      reference: verse.reference,
      osis: verse.osis,
      text: verse.text,
      tokens: tokenize(verse.text),
    })
  }
  for (const entry of library.lexicon) {
    docs.push({
      id: entry.id,
      kind: 'lexicon',
      certainty: 'lexical',
      translation: null,
      reference: entry.id,
      osis: entry.osis || null,
      text: entry.text,
      tokens: tokenize(entry.text),
    })
  }
  for (const record of library.records) {
    docs.push({
      id: record.id,
      kind: record.kind,
      certainty: record.certainty,
      translation: null,
      reference: record.title,
      osis: record.osis || null,
      text: record.body,
      tokens: tokenize(`${record.title} ${record.body}`),
    })
  }

  const docFrequency = new Map()
  for (const doc of docs) {
    for (const token of new Set(doc.tokens)) {
      docFrequency.set(token, (docFrequency.get(token) || 0) + 1)
    }
  }
  const avgLength = average(docs.map((doc) => doc.tokens.length))
  const vectors = docs.map((doc) => embedText(doc.text))
  const total = docs.length

  function bm25(doc, queryTokens) {
    const counts = new Map()
    for (const token of doc.tokens) counts.set(token, (counts.get(token) || 0) + 1)
    let score = 0
    for (const token of queryTokens) {
      const freq = counts.get(token) || 0
      if (!freq) continue
      const df = docFrequency.get(token) || 0
      const idf = Math.log(1 + (total - df + 0.5) / (df + 0.5))
      const denom = freq + K1 * (1 - B + B * (doc.tokens.length / (avgLength || 1)))
      score += idf * ((freq * (K1 + 1)) / denom)
    }
    return score
  }

  function ranked(scoreFn, queryTokens, queryVector) {
    const scored = []
    for (let i = 0; i < docs.length; i += 1) {
      const score = scoreFn(docs[i], queryTokens, queryVector, vectors[i])
      if (score > 0) scored.push({ index: i, score })
    }
    scored.sort((a, b) => b.score - a.score)
    return scored
  }

  return {
    size: docs.length,
    search(question, limit = 6) {
      const started = performance.now()
      const cross = crossReferenceHits(library, question, limit)
      if (cross) return { hits: cross, ms: performance.now() - started }
      const named = namedRecordHit(library, question)
      if (named) return { hits: [named], ms: performance.now() - started }
      const lexicon = lexiconHit(library, question)
      const routed = routeHits(library, question, limit)
      if (routed) return { hits: routed, ms: performance.now() - started }
      const direct = directVerses(library, question)
      const queryTokens = tokenize(question, { expand: true })
      const queryVector = embedText(question, { expand: true })
      const keywordRanks = ranked((doc, tokens) => bm25(doc, tokens), queryTokens)
      const semanticRanks = ranked((_doc, _tokens, vector, docVector) => {
        const similarity = cosine(vector, docVector)
        return similarity > 0.18 ? similarity : 0
      }, queryTokens, queryVector)
      const fused = new Map()
      const add = (rows, weight) => {
        rows.slice(0, 12).forEach((row, rank) => {
          const current = fused.get(row.index) || 0
          fused.set(row.index, current + weight / (RRF_K + rank + 1))
        })
      }
      add(keywordRanks, 3)
      add(semanticRanks, 1)
      const hits = [...fused.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([index, score]) => toHit(docs[index], score))
      const seen = new Set(hits.map((hit) => hit.id))
      const pinned = [...(lexicon ? [lexicon] : []), ...direct].filter((hit) => !seen.has(hit.id))
      const merged = [...pinned, ...hits].slice(0, limit)
      return { hits: merged, ms: performance.now() - started }
    },
  }
}

function toHit(doc, score) {
  return {
    id: doc.id,
    kind: doc.kind,
    certainty: doc.certainty,
    translation: doc.translation,
    reference: doc.reference,
    osis: doc.osis,
    text: doc.text,
    score,
  }
}

export function relatedPassages(library, osis, limit = 3) {
  const hits = []
  for (const target of linksFor(library, osis)) {
    const stored = library.byOsis?.get(target)
    if (!stored) continue
    hits.push({
      id: `xref-${osis}-${target}`,
      kind: 'cross_reference',
      certainty: 'scripture',
      translation: 'kjv',
      reference: stored.reference,
      osis: stored.osis,
      text: stored.text,
      score: 1,
    })
  }
  return hits.slice(0, limit)
}

function linksFor(library, osis) {
  if (!library.crossRefs) return []
  if (library.crossRefs instanceof Map) return library.crossRefs.get(osis) || []
  return library.crossRefs[osis] || []
}

function crossReferenceHits(library, question, limit) {
  const match = /cross[- ]references?\s+for\s+(.+)$/i.exec(String(question || '').trim())
  if (!match) return null
  const source = directVerses(library, match[1])
  const hits = []
  for (const verse of source) {
    for (const osis of linksFor(library, verse.osis)) {
      const stored = library.byOsis?.get(osis)
      if (!stored) continue
      hits.push({
        id: `xref-${verse.osis}-${osis}`,
        kind: 'cross_reference',
        certainty: 'scripture',
        translation: 'kjv',
        reference: stored.reference,
        osis: stored.osis,
        text: stored.text,
        score: 1,
      })
    }
  }
  return hits.slice(0, limit)
}

function namedRecordHit(library, question) {
  const match = /biblical history of\s+(.+)$/i.exec(String(question || '').trim())
  if (!match) return null
  const name = match[1].trim().toLowerCase()
  const record = library.records.find((row) => String(row.title || '').toLowerCase().endsWith(name))
  if (!record) return null
  return {
    id: record.id,
    kind: record.kind,
    certainty: record.certainty,
    translation: null,
    reference: record.title,
    osis: record.osis || null,
    text: record.body,
    score: 1,
  }
}

function routeHits(library, question, limit) {
  const route = matchStudyRoute(question)
  if (!route) return null
  const record = library.records.find((row) => row.id === route.recordId)
  if (!record) return null
  const note = {
    id: record.id,
    kind: record.kind,
    certainty: record.certainty,
    translation: null,
    reference: record.title,
    osis: record.osis || null,
    text: record.body,
    score: 1,
    pinned: true,
  }
  const verses = []
  for (const osis of record.osis || []) {
    const stored = library.byOsis?.get(osis)
    if (!stored) continue
    verses.push({
      id: stored.key,
      kind: 'scripture',
      certainty: 'scripture',
      translation: 'kjv',
      reference: stored.reference,
      osis: stored.osis,
      text: stored.text,
      score: 1,
      pinned: true,
    })
  }
  return [note, ...verses].slice(0, limit)
}

function lexiconHit(library, question) {
  const match = /strong'?s?\s+([hg]\d+)/i.exec(String(question || ''))
  if (!match) return null
  const id = match[1].toUpperCase()
  const entry = library.lexicon.find((row) => row.id === id)
  if (!entry) return null
  return {
    id: entry.id,
    kind: 'lexicon',
    certainty: 'lexical',
    translation: null,
    reference: entry.id,
    osis: null,
    text: entry.text,
    score: 1,
  }
}

function directVerses(library, question) {
  const parsed = parseReference(question)
  const refs = parsed ? [parsed] : findReferences(question)
  const hits = []
  for (const ref of refs) {
    for (let verse = ref.verseStart; verse <= ref.verseEnd; verse += 1) {
    const stored = library.verseMap.get(verseKey('kjv', ref.book, ref.chapter, verse))
    if (!stored) continue
    hits.push({
      id: stored.key,
      kind: 'scripture',
      certainty: 'scripture',
      translation: 'kjv',
      reference: displayReference(ref.book, ref.chapter, verse),
      osis: osisId(ref.book, ref.chapter, verse),
      text: stored.text,
      score: 1,
    })
    }
  }
  return hits
}
