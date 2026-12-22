import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const PRIVATE_FIELDS = ['userId', 'user_id', 'displayName', 'messages', 'conversation', 'summary', 'journal', 'prayer']
const curatedPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/curated-public-questions.json')

export function normalizeQuestion(question) {
  return String(question || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function curatedQuestions() {
  return new Set(JSON.parse(readFileSync(curatedPath, 'utf8')).map(normalizeQuestion))
}

export function assertPublicRequest(request, curated = curatedQuestions()) {
  if (!request || typeof request !== 'object') throw new Error('A public question is required.')
  for (const field of PRIVATE_FIELDS) {
    if (request[field] != null) throw new Error('Private conversation fields cannot be cached.')
  }
  const question = String(request.question || '').trim()
  if (question.length < 3 || question.length > 280 || question.includes('\n')) {
    throw new Error('Personal spiritual conversations are not cached.')
  }
  const normalized = normalizeQuestion(question)
  if (!curated.has(normalized)) throw new Error('Only curated public questions are cached.')
  return normalized
}

export function publicCacheKey(question, libraryVersion) {
  return createHash('sha256').update(`${libraryVersion}\n${normalizeQuestion(question)}`).digest('hex')
}

export function createPublicCache({ max = 200 } = {}) {
  const entries = new Map()
  return {
    size() {
      return entries.size
    },
    get(request, libraryVersion) {
      const question = assertPublicRequest(request)
      const key = publicCacheKey(question, libraryVersion)
      const found = entries.get(key)
      if (!found) return null
      entries.delete(key)
      entries.set(key, found)
      return found.pack
    },
    set(request, libraryVersion, pack) {
      const question = assertPublicRequest(request)
      if (pack?.userId || pack?.displayName || pack?.messages) {
        throw new Error('Cached knowledge packs cannot carry private fields.')
      }
      const key = publicCacheKey(question, libraryVersion)
      const ids = (pack?.hits || []).map((hit) => ({
        id: hit.id,
        kind: hit.kind,
        certainty: hit.certainty,
        reference: hit.reference,
        osis: hit.osis,
        translation: hit.translation,
      }))
      entries.set(key, { pack: { hits: ids, cached: true } })
      while (entries.size > max) {
        const oldest = entries.keys().next().value
        entries.delete(oldest)
      }
      return key
    },
  }
}
