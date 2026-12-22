import { readFileSync, writeFileSync } from 'node:fs'

const books = JSON.parse(readFileSync('data/knowledge/library/scripture/en_kjv.json', 'utf8'))
const names = {
  Psalm: 'Psalms',
  Psalms: 'Psalms',
}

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

function rewriteFile(file, pattern) {
  const source = readFileSync(file, 'utf8')
  let changed = 0
  const next = source.replace(pattern, (full, ref) => {
    const text = citation(ref)
    if (!text) return full
    changed += 1
    return full.replace(/text: '((?:\\'|[^'])*)'/, `text: '${text.replace(/'/g, "\\'")}'`)
  })
  writeFileSync(file, next)
  return changed
}

const searchChanged = rewriteFile('src/pages/Search.jsx', /\{ ref: '([^']+)', text: '((?:\\'|[^'])*)' \}/g)
const memorizeChanged = rewriteFile('src/pages/Memorize.jsx', /\{ reference: '([^']+)', text: '((?:\\'|[^'])*)' \}/g)
const flashChanged = rewriteFile('src/data/verseFlashcards.js', /ref: '([^']+)', text: '((?:\\'|[^'])*)'/g)
console.log(JSON.stringify({ searchChanged, memorizeChanged, flashChanged }))
