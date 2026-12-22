import { createHash } from 'node:crypto'
import { createWriteStream, readdirSync, readFileSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import { inflateSync } from 'node:zlib'
import { bookByOsis } from '../../server/knowledge/books.js'
import { flattenScripture } from '../../server/knowledge/pipeline.js'
import { osisFromMarkup, plainStudyText, studyRecord } from '../../server/knowledge/records.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
let knownIds = null
const cacheDir = path.join(root, 'data/knowledge/incoming/cache/sword')
const incomingDir = path.join(root, 'data/knowledge/incoming')
const mirror = 'https://crosswire.org/ftpmirror/pub/sword/packages/rawzip'

const SOURCES = [
  {
    file: 'Easton.zip',
    id: 'easton-1897',
    title: "Easton's Illustrated Bible Dictionary (1897)",
    license: 'public-domain',
    license_url: 'https://crosswire.org/ftpmirror/pub/sword/raw/mods.d/easton.conf',
    attribution: "Matthew George Easton, Illustrated Bible Dictionary, third edition (Thomas Nelson, 1897). Public domain. Text from the CrossWire Easton module. Illustrations are not included. Historical reference, not Scripture.",
    kind: 'dictionary',
    certainty: 'historical',
    parse: 'zld',
  },
  {
    file: 'Smith.zip',
    id: 'smith-1884',
    title: "Smith's Bible Dictionary (1884)",
    license: 'public-domain',
    license_url: 'https://crosswire.org/ftpmirror/pub/sword/raw/mods.d/smith.conf',
    attribution: "William Smith, Smith's Bible Dictionary (1884). Public domain. Text from the CrossWire Smith module. Historical reference, not Scripture.",
    kind: 'dictionary',
    certainty: 'historical',
    parse: 'rawld',
  },
  {
    file: 'AbbottSmith.zip',
    id: 'abbottsmith-1922',
    title: "Abbott-Smith Manual Greek Lexicon of the New Testament (1922)",
    license: 'public-domain',
    license_url: 'https://crosswire.org/ftpmirror/pub/sword/raw/mods.d/abbottsmith.conf',
    attribution: 'G. Abbott-Smith, A Manual Greek Lexicon of the New Testament (New York: Scribner, 1922). Public domain. Greek word-study glosses, not a Bible translation and not a modern critical lexicon.',
    kind: 'lexicon',
    certainty: 'lexical',
    parse: 'zld',
  },
  {
    file: 'Torrey.zip',
    id: 'torrey-topical',
    title: "Torrey's New Topical Textbook",
    license: 'public-domain',
    license_url: 'https://crosswire.org/ftpmirror/pub/sword/raw/mods.d/torrey.conf',
    attribution: "R. A. Torrey, New Topical Textbook. Public-domain reprint distributed by CrossWire. A topical study arrangement, not Scripture and not a ranked system of faith.",
    kind: 'topical',
    certainty: 'interpretive',
    parse: 'rawld',
  },
  {
    file: 'MHCC.zip',
    id: 'mhcc-public-domain',
    title: "Matthew Henry's Concise Commentary",
    license: 'public-domain',
    license_url: 'https://crosswire.org/ftpmirror/pub/sword/raw/mods.d/mhcc.conf',
    attribution: "Matthew Henry, Concise Commentary on the Whole Bible. Public domain. Chapter notes from the CrossWire MHCC module. Commentary is an interpretation, not the text of Scripture.",
    kind: 'commentary',
    certainty: 'interpretive',
    parse: 'zcom',
  },
]

await mkdir(cacheDir, { recursive: true })
const written = []
for (const source of SOURCES) {
  const zipPath = path.join(cacheDir, source.file)
  await download(`${mirror}/${source.file}`, zipPath)
  const dir = path.join(cacheDir, source.id)
  await extractZip(zipPath, dir)
  const records = (source.parse === 'zcom' ? commentaryRecords(dir, source) : dictionaryRecords(dir, source))
    .map((record) => ({ ...record, osis: record.osis.filter((id) => knownVerseIds().has(id)) }))
  const out = path.join(incomingDir, `${source.id}.json`)
  await writeFile(out, JSON.stringify({
    id: source.id,
    title: source.title,
    license: source.license,
    license_url: source.license_url,
    commercial_use: true,
    attribution: source.attribution,
    records,
  }))
  written.push({ id: source.id, records: records.length, license: source.license })
  console.log(JSON.stringify(written.at(-1)))
}
console.log(JSON.stringify({ sources: written }))

async function download(url, file) {
  try {
    await readFile(file)
    return
  } catch {
    /* download */
  }
  const response = await fetch(url, { headers: { 'user-agent': 'AbidingAnchorStaging/1.0 (public-domain knowledge ingest)' } })
  if (!response.ok) throw new Error(`Could not download ${url}`)
  await pipeline(Readable.fromWeb(response.body), createWriteStream(file))
}

async function extractZip(zipPath, dir) {
  const { execFile } = await import('node:child_process')
  const { promisify } = await import('node:util')
  await mkdir(dir, { recursive: true })
  await promisify(execFile)('powershell', ['-NoProfile', '-Command', `Expand-Archive -Path '${zipPath}' -DestinationPath '${dir}' -Force`])
}

function dictionaryRecords(dir, source) {
  const files = walk(dir)
  const records = []
  const seen = new Set()
  if (source.parse === 'zld') {
    const dat = files.find((file) => file.endsWith('.zdt'))
    const index = files.find((file) => file.endsWith('.zdx'))
    if (!dat || !index) return records
    for (const entry of zldEntries(read(dat), read(index))) pushRecord(records, seen, source, entry)
  } else {
    const dat = files.find((file) => file.endsWith('.dat'))
    const index = files.find((file) => file.endsWith('.idx'))
    if (!dat) return records
    const raw = read(dat)
    const entries = raw.subarray(0, 1).toString('utf8') === '<'
      ? rawLdEntries(raw, read(index))
      : plainDictionary(raw.toString('utf8'))
    for (const entry of entries) pushRecord(records, seen, source, entry)
  }
  return records
}

function pushRecord(records, seen, source, entry) {
  const title = cleanTitle(entry.title)
  if (!title || title.length < 2 || seen.has(title.toLowerCase())) return
  const record = studyRecord({
    id: `${source.id}-${slug(title)}`,
    title: `${label(source)}: ${title}`,
    xml: entry.xml,
    certainty: source.certainty,
    kind: source.kind,
    minimum: source.kind === 'lexicon' ? 40 : 80,
  })
  if (!record) return
  seen.add(title.toLowerCase())
  records.push(record)
}

function commentaryRecords(dir, source) {
  const files = walk(dir)
  const chunks = []
  for (const testament of ['ot', 'nt']) {
    const data = files.find((file) => file.endsWith(`${testament}.bzz`))
    const index = files.find((file) => file.endsWith(`${testament}.bzs`))
    if (!data || !index) continue
    chunks.push(inflateBlocks(read(data), read(index)).toString('utf8'))
  }
  const xml = chunks.join('\n')
  const records = []
  const pattern = /osisID="([A-Za-z0-9]+)\.(\d+)"/g
  const marks = []
  for (const match of xml.matchAll(pattern)) {
    if (xml.slice(match.index, match.index + match[0].length + 8).includes('.')) {
      const after = xml.slice(match.index + match[0].length, match.index + match[0].length + 1)
      if (after === '.') continue
    }
    marks.push({ book: match[1], chapter: Number(match[2]), index: match.index })
  }
  const unique = []
  const seen = new Set()
  for (const mark of marks) {
    const key = `${mark.book}.${mark.chapter}`
    if (!bookByOsis(mark.book) || seen.has(key)) continue
    seen.add(key)
    unique.push(mark)
  }
  unique.forEach((mark, index) => {
    const end = unique[index + 1]?.index || mark.index + 2500
    const slice = xml.slice(mark.index, Math.min(end, mark.index + 2500))
    const body = plainStudyText(slice)
    if (body.length < 80) return
    records.push({
      id: `${source.id}-${mark.book}-${mark.chapter}`,
      kind: source.kind,
      certainty: source.certainty,
      title: `Matthew Henry concise: ${mark.book} ${mark.chapter}`,
      osis: osisFromMarkup(slice).length ? osisFromMarkup(slice) : [`${mark.book}.${mark.chapter}.1`],
      body: `Interpretation, not Scripture. ${body}`.slice(0, 900),
    })
  })
  return records
}

function zldEntries(data, index) {
  const text = inflateBlocks(data, index).toString('utf8')
  const entries = []
  for (const part of text.split(/<entry(?:Free)?\b/)) {
    const title = /\bn="([^"]+)"/.exec(part)?.[1] || /<title>([^<]+)<\/title>/.exec(part)?.[1]
    if (!title) continue
    entries.push({ title, xml: part })
  }
  return entries
}

function plainDictionary(text) {
  return text.split(/\r?\n\r?\n/).map((part) => {
    const lines = part.split(/\r?\n/).map((line) => line.trim()).filter(Boolean)
    if (lines.length < 2) return null
    return { title: lines[0], xml: lines.slice(1).join(' ') }
  }).filter(Boolean)
}

function rawLdEntries(data, index) {
  const entries = []
  let cursor = 0
  while (cursor + 8 < index.length) {
    const offset = index.readUInt32LE(cursor)
    const size = index.readUInt32LE(cursor + 4)
    cursor += 8
    const end = index.indexOf(0, cursor)
    if (end < 0) break
    const title = index.slice(cursor, end).toString('utf8')
    cursor = end + 1
    if (!title || offset < 0 || size <= 0 || offset + size > data.length) continue
    entries.push({ title, xml: data.subarray(offset, offset + size).toString('utf8') })
  }
  return entries
}

function inflateBlocks(data, index) {
  const width = index.length % 12 === 0 ? 12 : 8
  const parts = []
  for (let cursor = 0; cursor + width <= index.length; cursor += width) {
    const offset = index.readUInt32LE(cursor)
    const size = index.readUInt32LE(cursor + 4)
    if (!size || offset + size > data.length) continue
    try {
      parts.push(inflateSync(data.subarray(offset, offset + size)))
    } catch {
      /* skip a block that is not a zlib stream */
    }
  }
  return Buffer.concat(parts)
}

function walk(dir) {
  const found = []
  const stack = [dir]
  while (stack.length) {
    const current = stack.pop()
    const entries = list(current)
    for (const entry of entries) {
      const full = path.join(current, entry.name)
      if (entry.isDirectory()) stack.push(full)
      else found.push(full)
    }
  }
  return found
}

function list(dir) {
  return readdirSync(dir, { withFileTypes: true })
}

function read(file) {
  return readFileSync(file)
}

function cleanTitle(value) {
  return plainStudyText(value).replace(/\s+/g, ' ').trim().slice(0, 80)
}

function slug(value) {
  const ascii = value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
  const hash = createHash('sha256').update(value).digest('hex').slice(0, 8)
  return `${ascii || 'entry'}-${hash}`
}

function knownVerseIds() {
  if (!knownIds) {
    const books = JSON.parse(readFileSync(path.join(root, 'data/knowledge/library/scripture/en_kjv.json'), 'utf8'))
    knownIds = new Set(flattenScripture('kjv', books).map((verse) => verse.osis))
  }
  return knownIds
}

function label(source) {
  if (source.id.startsWith('easton')) return 'Easton'
  if (source.id.startsWith('smith')) return 'Smith'
  if (source.id.startsWith('abbottsmith')) return 'Abbott-Smith'
  if (source.id.startsWith('torrey')) return 'Torrey'
  return 'Study'
}
