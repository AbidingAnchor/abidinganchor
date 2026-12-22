import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const titles = [
  'Bethlehem', 'Jerusalem', 'Nazareth', 'Galilee', 'Egypt', 'Babylon', 'Assyria', 'Rome', 'Corinth',
  'Antioch', 'Sinai', 'Damascus', 'Nineveh', 'Samaria', 'Capernaum', 'Moses', 'David', 'Paul',
  'Abraham', 'Peter', 'Isaiah', 'Pharaoh', 'Herod', 'Pharisees', 'Sadducees', 'Passover', 'Sabbath',
  'Temple', 'Messiah', 'Exodus', 'Canaan', 'Gethsemane', 'Golgotha', 'Pilate', 'Synagogue', 'Prophet',
  'Jordan', 'Covenant', 'Priest', 'Scriptures',
]

function plain(wikitext) {
  return String(wikitext || '')
    .replace(/\{\{[^}]*\}\}/g, ' ')
    .replace(/\[\[(?:[^|\]]+\|)?([^\]]+)\]\]/g, '$1')
    .replace(/'''/g, '')
    .replace(/''/g, '')
    .replace(/==+\s*/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 900)
}

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/incoming/easton-1897.json')
let records = []
try {
  records = JSON.parse(await readFile(out, 'utf8')).records || []
} catch {
  records = []
}
const have = new Set(records.map((record) => record.id))
for (const title of titles) {
  const id = `easton-${title.toLowerCase()}`
  if (have.has(id)) continue
  const page = encodeURIComponent(`Easton's Bible Dictionary (1897)/${title}`)
  const response = await fetch(`https://en.wikisource.org/w/api.php?action=parse&page=${page}&prop=wikitext&format=json`, {
    headers: { 'user-agent': 'AbidingAnchorStaging/1.0 (biblical knowledge ingest; public-domain Easton 1897)' },
  })
  const raw = await response.text()
  if (!raw.startsWith('{')) {
    console.log('stop', title, raw.slice(0, 80))
    break
  }
  const data = JSON.parse(raw)
  const body = plain(data?.parse?.wikitext?.['*'])
  if (!response.ok || data?.error || body.length < 80) {
    console.log('skip', title, response.status, data?.error?.code || body.length)
    continue
  }
  records.push({
    id,
    kind: 'dictionary',
    certainty: 'historical',
    title: `Easton: ${title}`,
    osis: [],
    body,
  })
  await new Promise((resolve) => setTimeout(resolve, 800))
}

await writeFile(out, JSON.stringify({
  id: 'easton-1897',
  title: "Easton's Illustrated Bible Dictionary (1897)",
  license: 'public-domain',
  license_url: 'https://en.wikisource.org/wiki/Easton%27s_Bible_Dictionary_(1897)',
  commercial_use: true,
  attribution: "Matthew George Easton, Illustrated Bible Dictionary (1897), public domain. Articles transcribed from Wikisource. Historical reference, not Scripture.",
  records,
}, null, 2))
console.log(JSON.stringify({ articles: records.length, titles: records.map((record) => record.title) }, null, 2))
