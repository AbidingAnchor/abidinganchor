import { readFileSync, writeFileSync } from 'node:fs'

for (const file of ['src/pages/Search.jsx', 'src/pages/Memorize.jsx', 'src/data/verseFlashcards.js', 'src/pages/ScriptureArt.jsx']) {
  const next = readFileSync(file, 'utf8').replace(/text: '((?:\\'|[^'])*)'/g, (_, text) => {
    const cleaned = text
      .replace(/\s+,/g, ',')
      .replace(/\s+\./g, '.')
      .replace(/\s+:/g, ':')
      .replace(/\s+;/g, ';')
      .replace(/\s{2,}/g, ' ')
      .trim()
    return `text: '${cleaned}'`
  })
  writeFileSync(file, next)
}
console.log('cleaned')
