import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildLibrary } from '../../server/knowledge/pipeline.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge')
const strongsDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../src/data')
const library = await buildLibrary({ root, strongsDir })
console.log(JSON.stringify({
  library_version: library.version,
  verses: library.verses.length,
  lexicon: library.lexicon.length,
  records: library.records.length,
  retrieval_connected: false,
}, null, 2))
