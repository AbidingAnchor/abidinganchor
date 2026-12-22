import { createHash } from 'node:crypto'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { bookByAbbrev, bookByOsis } from './books.js'
import { EMBEDDING_MODEL } from './embed.js'
import { SCRIPTURE_SOURCES, STRONGS_SOURCE, assertAllowedLicense } from './licenses.js'
import { displayReference, osisId, verseKey } from './references.js'

function sha256(value) {
  return createHash('sha256').update(value).digest('hex')
}

export function flattenScripture(translation, books) {
  const verses = []
  for (const sourceBook of books) {
    const book = bookByAbbrev(sourceBook.abbrev)
    if (!book) throw new Error(`Unknown book abbreviation ${sourceBook.abbrev} in ${translation}.`)
    sourceBook.chapters.forEach((chapter, chapterIndex) => {
      chapter.forEach((text, verseIndex) => {
        const cleaned = String(text || '').replace(/\s+/g, ' ').trim()
        if (!cleaned) return
        const chapterNumber = chapterIndex + 1
        const verseNumber = verseIndex + 1
        verses.push({
          key: verseKey(translation, book, chapterNumber, verseNumber),
          translation,
          osis: osisId(book, chapterNumber, verseNumber),
          reference: displayReference(book, chapterNumber, verseNumber),
          text: cleaned,
        })
      })
    })
  }
  return verses
}

function checkCanary(source, verses) {
  const canary = source.canary
  const verse = verses.find((row) => row.reference === `${canary.book} ${canary.chapter}:${canary.verse}`)
  if (!verse) throw new Error(`${source.id} is missing ${canary.book} ${canary.chapter}:${canary.verse}.`)
  if (canary.text && verse.text !== canary.text) {
    throw new Error(`${source.id} failed the quotation canary for ${verse.reference}.`)
  }
  if (canary.includes && !verse.text.toLowerCase().includes(canary.includes.toLowerCase())) {
    throw new Error(`${source.id} failed the quotation canary for ${verse.reference}.`)
  }
}

export function lexiconFromStrongs(hebrew, greek) {
  const rows = []
  for (const [id, entry] of Object.entries(hebrew)) rows.push(lexiconRow(id, entry))
  for (const [id, entry] of Object.entries(greek)) rows.push(lexiconRow(id, entry))
  return rows
}

function lexiconRow(id, entry) {
  const gloss = String(entry.strongs_def || entry.kjv_def || '').replace(/\s+/g, ' ').trim()
  const lemma = entry.lemma || ''
  const translit = entry.translit || entry.xlit || ''
  return {
    id,
    text: `${id} ${lemma} ${translit} ${gloss}`.replace(/\s+/g, ' ').trim(),
    gloss,
  }
}

export function acceptRecords(records, verses) {
  const byOsis = new Map(verses.filter((verse) => verse.translation === 'kjv').map((verse) => [verse.osis, verse]))
  const seen = new Map()
  const accepted = []
  for (const record of records) {
    assertRecord(record, byOsis)
    const hash = sha256(`${record.certainty}\n${record.body}`)
    if (seen.has(hash)) continue
    seen.set(hash, record.id)
    accepted.push({ ...record, content_hash: hash, version: 1 })
  }
  return accepted
}

function assertRecord(record, byOsis) {
  if (!record?.id || !record.body || !record.certainty) throw new Error('A knowledge record needs an id, body, and certainty.')
  const allowed = new Set(['scripture', 'historical', 'lexical', 'interpretive', 'disputed'])
  if (!allowed.has(record.certainty)) throw new Error(`Rejected ${record.id}: unknown certainty ${record.certainty}.`)
  for (const osis of record.osis || []) {
    if (!byOsis.has(osis)) throw new Error(`Rejected ${record.id}: ${osis} is not in the stored King James text.`)
    if (!bookByOsis(osis.split('.')[0])) throw new Error(`Rejected ${record.id}: unknown OSIS ${osis}.`)
  }
}

export async function readIncoming(dir) {
  let names = []
  try {
    names = await readdir(dir)
  } catch {
    return []
  }
  const sources = []
  for (const name of names) {
    if (!name.endsWith('.json')) continue
    const source = JSON.parse(await readFile(path.join(dir, name), 'utf8'))
    assertAllowedLicense(source)
    sources.push(source)
  }
  return sources
}

export function libraryFromParts({ scripture, lexicon, incoming, extraSources = [] }) {
  const verses = scripture.flatMap((source) => {
    const rows = flattenScripture(source.id, source.books)
    checkCanary(source, rows)
    return rows
  })
  const records = acceptRecords(incoming.flatMap((source) => (source.records || []).map((record) => ({
    ...record,
    source_id: source.id,
  }))), verses)
  const sources = [
    ...scripture.map((source) => ({
      id: source.id,
      title: source.title,
      license: source.license,
      attribution: source.attribution,
      content_hash: sha256(JSON.stringify(source.books.length)),
    })),
    ...extraSources,
    ...incoming.map((source) => ({
      id: source.id,
      title: source.title,
      license: source.license,
      license_url: source.license_url || null,
      attribution: source.attribution,
      content_hash: sha256(JSON.stringify(source.records)),
    })),
  ]
  const version = sha256(JSON.stringify({
    model: EMBEDDING_MODEL,
    verses: verses.map((verse) => verse.key + verse.text),
    records: records.map((record) => record.content_hash),
    lexicon: lexicon.length,
  }))
  return finalize({ version, sources, verses, lexicon, records })
}

function finalize(library) {
  const verseMap = new Map(library.verses.map((verse) => [verse.key, verse]))
  const byOsis = new Map(library.verses.filter((verse) => verse.translation === 'kjv').map((verse) => [verse.osis, verse]))
  const crossRefs = library.crossRefs instanceof Map ? library.crossRefs : new Map(Object.entries(library.crossRefs || {}))
  const verseWords = library.verseWords instanceof Map ? library.verseWords : new Map(Object.entries(library.verseWords || {}))
  const lexiconById = new Map((library.lexicon || []).map((entry) => [entry.id, entry]))
  return { ...library, verseMap, byOsis, crossRefs, verseWords, lexiconById }
}

const CROSS_REF_URL = 'https://raw.githubusercontent.com/scrollmapper/bible_databases/master/sources/extras/cross_references.txt'

export async function importCrossReferences(filePath, verses, fetchImpl) {
  let raw
  try {
    raw = await readFile(filePath, 'utf8')
  } catch {
    const response = await fetchImpl(CROSS_REF_URL)
    if (!response.ok) return {}
    raw = await response.text()
    await mkdir(path.dirname(filePath), { recursive: true })
    await writeFile(filePath, raw)
  }
  const known = new Set(verses.filter((verse) => verse.translation === 'kjv').map((verse) => verse.osis))
  const grouped = new Map()
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith('From')) continue
    const [from, to, votesRaw] = line.split('\t')
    const votes = Number(votesRaw)
    if (!known.has(from) || !votes || votes <= 0) continue
    const target = String(to || '').split('-')[0]
    if (!known.has(target) || target === from) continue
    const bucket = grouped.get(from) || []
    bucket.push({ osis: target, votes })
    grouped.set(from, bucket)
  }
  const links = {}
  for (const [from, bucket] of grouped) {
    links[from] = bucket
      .sort((a, b) => b.votes - a.votes)
      .filter((item, index, list) => list.findIndex((other) => other.osis === item.osis) === index)
      .slice(0, 5)
      .map((item) => item.osis)
  }
  return links
}

export async function loadLibrary(dir) {
  const manifest = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'))
  const verses = []
  for (const source of SCRIPTURE_SOURCES) {
    const books = JSON.parse(await readFile(path.join(dir, 'scripture', source.file), 'utf8'))
    const rows = flattenScripture(source.id, books)
    checkCanary(source, rows)
    verses.push(...rows)
  }
  const lexicon = JSON.parse(await readFile(path.join(dir, 'lexicon.json'), 'utf8'))
  const records = JSON.parse(await readFile(path.join(dir, 'records.json'), 'utf8'))
  let crossRefs = {}
  try {
    crossRefs = JSON.parse(await readFile(path.join(dir, 'crossrefs.json'), 'utf8'))
  } catch {
    crossRefs = {}
  }
  let verseWords = {}
  try {
    verseWords = JSON.parse(await readFile(path.join(dir, 'verse-words.json'), 'utf8'))
  } catch {
    verseWords = {}
  }
  return finalize({
    version: manifest.library_version,
    sources: manifest.sources,
    verses,
    lexicon,
    records,
    crossRefs,
    verseWords,
  })
}

export async function buildLibrary({ root, fetchImpl = fetch, strongsDir }) {
  const cacheDir = path.join(root, 'incoming', 'cache')
  const libraryDir = path.join(root, 'library')
  await mkdir(cacheDir, { recursive: true })
  await mkdir(path.join(libraryDir, 'scripture'), { recursive: true })
  const scripture = []
  for (const source of SCRIPTURE_SOURCES) {
    assertAllowedLicense(source)
    const cachePath = path.join(cacheDir, source.file)
    let raw
    try {
      raw = await readFile(cachePath, 'utf8')
    } catch {
      const response = await fetchImpl(source.url)
      if (!response.ok) throw new Error(`Could not download ${source.title}.`)
      raw = await response.text()
      await writeFile(cachePath, raw)
    }
    const books = JSON.parse(raw)
    scripture.push({ ...source, books, hash: sha256(raw) })
    await writeFile(path.join(libraryDir, 'scripture', source.file), raw)
  }
  const hebrew = JSON.parse(await readFile(path.join(strongsDir, 'strongsHebrew.json'), 'utf8'))
  const greek = JSON.parse(await readFile(path.join(strongsDir, 'strongsGreek.json'), 'utf8'))
  const lexicon = lexiconFromStrongs(hebrew, greek)
  const incoming = await readIncoming(path.join(root, 'incoming'))
  const library = libraryFromParts({
    scripture,
    lexicon,
    incoming,
    extraSources: [{ ...STRONGS_SOURCE, content_hash: sha256(String(lexicon.length)) }],
  })
  const crossRefs = await importCrossReferences(path.join(cacheDir, 'cross_references.txt'), library.verses, fetchImpl)
  library.crossRefs = new Map(Object.entries(crossRefs))
  library.sources.push({
    id: 'openbible-crossrefs',
    title: 'OpenBible.info cross-reference graph',
    license: 'CC-BY-4.0',
    license_url: 'https://openbible.info/labs/cross-references/',
    attribution: 'OpenBible.info cross-reference votes, CC BY 4.0. Verse identifiers only. No English Standard Version text is stored.',
    content_hash: sha256(String(Object.keys(crossRefs).length)),
  })
  await writeFile(path.join(libraryDir, 'lexicon.json'), JSON.stringify(lexicon))
  await writeFile(path.join(libraryDir, 'records.json'), JSON.stringify(library.records, null, 2))
  await writeFile(path.join(libraryDir, 'crossrefs.json'), JSON.stringify(crossRefs))
  await writeFile(path.join(libraryDir, 'manifest.json'), JSON.stringify({
    library_version: library.version,
    pipeline_version: 2,
    embedding_model: EMBEDDING_MODEL,
    retrieval_connected: false,
    prepared_for: ['whats-on-your-heart', 'study-studio'],
    sources: library.sources,
    cross_references: Object.keys(crossRefs).length,
    ingest: 'Add a JSON source with an allow-listed license under data/knowledge/incoming, then run the ingest script. Local embeddings are rebuilt from the files. The model is not retrained.',
  }, null, 2))
  return library
}
