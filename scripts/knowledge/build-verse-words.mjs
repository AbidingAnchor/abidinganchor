import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  addMappedWord,
  parseTagntLine,
  parseTahotLine,
  verseWordsFromMaps,
} from '../../server/knowledge/verseWords.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const cacheDir = path.join(root, 'data/knowledge/incoming/cache/stepbible')
const libraryDir = path.join(root, 'data/knowledge/library')

const FILES = [
  'TAGNT-Mat-Jhn.txt',
  'TAGNT-Act-Rev.txt',
  'TAHOT-Gen-Deu.txt',
  'TAHOT-Jos-Est.txt',
  'TAHOT-Job-Sng.txt',
  'TAHOT-Isa-Mal.txt',
]

const map = new Map()
for (const name of FILES) {
  const raw = await readFile(path.join(cacheDir, name), 'utf8')
  for (const line of raw.split(/\r?\n/)) {
    const greek = parseTagntLine(line)
    if (greek) {
      addMappedWord(map, greek.osis, greek.id, greek.gloss)
      continue
    }
    const hebrew = parseTahotLine(line)
    if (!hebrew) continue
    for (const id of hebrew.ids) addMappedWord(map, hebrew.osis, id, hebrew.gloss)
  }
}

const verseWords = verseWordsFromMaps(map)
const encoded = JSON.stringify(verseWords)
await mkdir(libraryDir, { recursive: true })
await writeFile(path.join(libraryDir, 'verse-words.json'), encoded)

const manifestPath = path.join(libraryDir, 'manifest.json')
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'))
const source = {
  id: 'stepbible-tagnt-tahot',
  title: 'STEPBible TAGNT and TAHOT verse-to-word mappings',
  license: 'CC-BY-4.0',
  license_url: 'https://creativecommons.org/licenses/by/4.0/',
  attribution: 'Verse-to-Strong\'s mappings derived from STEP Bible TAGNT and TAHOT data, CC BY 4.0. Credit STEP Bible (www.STEPBible.org) and Tyndale House Cambridge. Mapping data only; Strong\'s glosses remain the 1890 public-domain dictionary.',
  content_hash: createHash('sha256').update(encoded).digest('hex'),
}
manifest.sources = [...(manifest.sources || []).filter((row) => row.id !== source.id), source]
await writeFile(manifestPath, JSON.stringify(manifest, null, 2))

const john = verseWords['John.15.13'] || []
const genesis = verseWords['Gen.1.1'] || []
console.log(JSON.stringify({
  verses: Object.keys(verseWords).length,
  john1513: john.map((row) => row.id),
  gen11: genesis.map((row) => row.id),
  johnHasHebrew: john.some((row) => row.id.startsWith('H')),
}, null, 2))
