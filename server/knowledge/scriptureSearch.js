import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createIndex } from './search.js'
import { loadLibrary } from './pipeline.js'
import { parseReference } from './references.js'

const libraryDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/library')
let ready

async function engine() {
  if (!ready) ready = loadLibrary(libraryDir).then((library) => ({ library, index: createIndex(library) }))
  return ready
}

export async function searchScripture(question, limit = 8) {
  const { index } = await engine()
  const found = index.search(question, limit)
  const exact = parseReference(question)
  const wanted = new Set()
  if (exact) {
    for (let verse = exact.verseStart; verse <= exact.verseEnd; verse += 1) {
      wanted.add(`${exact.book.osis}.${exact.chapter}.${verse}`)
    }
  }
  const hits = exact
    ? found.hits.filter((hit) => hit.kind === 'scripture' && wanted.has(hit.osis))
    : found.hits.filter((hit) => hit.kind === 'scripture' || hit.kind === 'cross_reference')
  const results = hits
    .map((hit) => ({
      id: hit.osis,
      reference: hit.reference,
      text: hit.text,
      osis: hit.osis,
      translation: 'kjv',
    }))
  return { results, ms: found.ms, source: 'local-kjv', ai: false }
}

export async function handleScriptureSearch({ method, url = '', body = '' }) {
  if (method !== 'GET' && method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const parsed = new URL(url || '/', 'http://127.0.0.1')
  let question = parsed.searchParams.get('q') || ''
  if (!question && method === 'POST') {
    const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
    question = payload.q || payload.question || ''
  }
  question = String(question || '').trim()
  if (question.length < 2 || question.length > 280) {
    return { status: 400, body: { error: 'Enter a short Scripture question.' } }
  }
  const result = await searchScripture(question)
  return { status: 200, body: result }
}
