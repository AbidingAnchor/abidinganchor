import { displayReference, findReferences, osisId, parseReference } from './references.js'

function normalize(text) {
  return String(text || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

export function quotations(text) {
  return [...String(text || '').matchAll(/"([^"]{8,})"/g)].map((match) => match[1].trim())
}

export function verseByReference(library, translation, ref) {
  const verses = []
  for (let verse = ref.verseStart; verse <= ref.verseEnd; verse += 1) {
    const stored = library.verseMap.get(`${translation}|${ref.book.osis}|${ref.chapter}|${verse}`)
    if (!stored) return null
    verses.push(stored)
  }
  return verses
}

export function validateReply(library, reply) {
  const problems = []
  const citations = []
  const known = findReferences(reply)
  for (const match of String(reply || '').matchAll(/\b([1-3]\s)?[A-Za-z][A-Za-z]+(?:\s[A-Za-z][A-Za-z]+){0,2}\s+\d+:\d+(?:-\d+)?/g)) {
    const covered = known.some((ref) => match[0].toLowerCase().includes(ref.raw.toLowerCase()))
    if (!covered && !parseReference(match[0])) problems.push({ type: 'missing-verse', reference: match[0] })
  }
  for (const ref of known) {
    const verses = verseByReference(library, 'kjv', ref)
      || verseByReference(library, 'web', ref)
      || verseByReference(library, 'asv', ref)
    if (!verses) {
      problems.push({ type: 'missing-verse', reference: ref.raw })
      continue
    }
    citations.push({
      reference: displayReference(ref.book, ref.chapter, ref.verseStart, ref.verseEnd),
      osis: verses.map((verse) => verse.osis),
      translation: verses[0].translation,
      text: verses.map((verse) => verse.text).join(' '),
    })
  }
  for (const quote of quotations(reply)) {
    const folded = normalize(quote)
    const matched = library.verses.some((verse) => normalize(verse.text).includes(folded))
    if (!matched) problems.push({ type: 'unstored-quotation', quote })
  }
  for (const citation of citations) {
    for (const quote of quotations(reply)) {
      const sameSentence = reply.includes(quote) && reply.includes(citation.reference)
      if (!sameSentence) continue
      if (!normalize(citation.text).includes(normalize(quote)) && !normalize(quote).includes(normalize(citation.text))) {
        const anywhere = library.verses.some((verse) => normalize(verse.text).includes(normalize(quote)))
        if (!anywhere) problems.push({ type: 'quote-mismatch', reference: citation.reference, quote })
      }
    }
  }
  return { ok: problems.length === 0, problems, citations }
}

export function citationForVerse(verse) {
  return {
    reference: verse.reference,
    osis: [osisIdFromVerse(verse)],
    translation: verse.translation,
    text: verse.text,
  }
}

function osisIdFromVerse(verse) {
  return verse.osis || osisId(verse.book, verse.chapter, verse.verse)
}
