import { bookByAlias, referenceAliases } from './books.js'

export function parseReference(input) {
  const text = String(input || '').toLowerCase().replace(/\./g, '').replace(/\s+/g, ' ').trim()
  const match = /^(.*)\s+(\d+):(\d+)(?:-(\d+))?$/.exec(text)
  if (!match) return null
  const book = bookByAlias(match[1])
  if (!book) return null
  const chapter = Number(match[2])
  const verseStart = Number(match[3])
  const verseEnd = match[4] ? Number(match[4]) : verseStart
  if (!chapter || !verseStart || verseEnd < verseStart || verseEnd - verseStart > 20) return null
  return { book, chapter, verseStart, verseEnd }
}

const REFERENCE_PATTERN = new RegExp(
  `\\b(${referenceAliases().map(escapeRegExp).join('|')})\\s+(\\d+):(\\d+)(?:-(\\d+))?`,
  'gi',
)

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function findReferences(text) {
  const found = []
  const source = String(text || '')
  for (const match of source.matchAll(REFERENCE_PATTERN)) {
    const parsed = parseReference(`${match[1]} ${match[2]}:${match[3]}${match[4] ? `-${match[4]}` : ''}`)
    if (parsed) found.push({ ...parsed, raw: match[0] })
  }
  return found
}

export function verseKey(translation, book, chapter, verse) {
  return `${translation}|${book.osis}|${chapter}|${verse}`
}

export function osisId(book, chapter, verse) {
  return `${book.osis}.${chapter}.${verse}`
}

export function displayReference(book, chapter, verseStart, verseEnd = verseStart) {
  const verses = verseEnd === verseStart ? String(verseStart) : `${verseStart}-${verseEnd}`
  return `${book.name} ${chapter}:${verses}`
}
