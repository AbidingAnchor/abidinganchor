import { readFileSync } from 'node:fs'

const books = JSON.parse(readFileSync('data/knowledge/library/scripture/en_kjv.json', 'utf8'))
const names = { Psalm: 'Psalms', Psalms: 'Psalms' }

function verseText(bookName, chapter, verse) {
  const name = names[bookName] || bookName
  const book = books.find((entry) => entry.name === name)
  return String(book?.chapters?.[chapter - 1]?.[verse - 1] || '').replace(/\s+/g, ' ').trim()
}

function citation(ref) {
  const match = String(ref).match(/^(.+?)\s+(\d+):(\d+)(?:-(\d+))?$/)
  if (!match) return ''
  const start = Number(match[3])
  const end = Number(match[4] || match[3])
  const parts = []
  for (let verse = start; verse <= end; verse += 1) {
    const text = verseText(match[1], Number(match[2]), verse)
    if (!text) return ''
    parts.push(text)
  }
  return parts.join(' ')
}

function normalize(text) {
  return String(text || '')
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.;:!?])/g, '$1')
    .trim()
}

const files = [
  ['src/pages/Search.jsx', /\{ ref: '([^']+)', text: '((?:\\'|[^'])*)' \}/g],
  ['src/pages/Memorize.jsx', /\{ reference: '([^']+)', text: '((?:\\'|[^'])*)' \}/g],
  ['src/data/verseFlashcards.js', /ref: '([^']+)', text: '((?:\\'|[^'])*)'/g],
  ['src/pages/ScriptureArt.jsx', /(?:ref|reference):\s*'([^']+)'[\s\S]{0,80}?text:\s*'((?:\\'|[^'])*)'/g],
]

const mismatches = []
for (const [file, pattern] of files) {
  const source = readFileSync(file, 'utf8')
  for (const match of source.matchAll(pattern)) {
    const expected = citation(match[1])
    const actual = normalize(match[2].replace(/\\'/g, "'"))
    if (!expected) {
      mismatches.push({ file, ref: match[1], reason: 'missing-kjv' })
      continue
    }
    if (normalize(expected) !== actual) {
      mismatches.push({ file, ref: match[1], expected: normalize(expected), actual })
    }
  }
}

console.log(JSON.stringify({ checkedFiles: files.map(([file]) => file), mismatches: mismatches.length, sample: mismatches.slice(0, 12) }, null, 2))
