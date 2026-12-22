/** Verse-to-Strong's mappings from STEPBible TAGNT/TAHOT (CC BY 4.0). */

export const STEP_BOOK_TO_OSIS = {
  Gen: 'Gen', Exo: 'Exod', Lev: 'Lev', Num: 'Num', Deu: 'Deut',
  Jos: 'Josh', Jdg: 'Judg', Rut: 'Ruth', '1Sa': '1Sam', '2Sa': '2Sam',
  '1Ki': '1Kgs', '2Ki': '2Kgs', '1Ch': '1Chr', '2Ch': '2Chr',
  Ezr: 'Ezra', Neh: 'Neh', Est: 'Esth', Job: 'Job', Psa: 'Ps',
  Pro: 'Prov', Ecc: 'Eccl', Sng: 'Song', Isa: 'Isa', Jer: 'Jer',
  Lam: 'Lam', Ezk: 'Ezek', Dan: 'Dan', Hos: 'Hos', Jol: 'Joel',
  Amo: 'Amos', Oba: 'Obad', Jon: 'Jonah', Mic: 'Mic', Nam: 'Nah',
  Hab: 'Hab', Zep: 'Zeph', Hag: 'Hag', Zec: 'Zech', Mal: 'Mal',
  Mat: 'Matt', Mrk: 'Mark', Luk: 'Luke', Jhn: 'John', Act: 'Acts',
  Rom: 'Rom', '1Co': '1Cor', '2Co': '2Cor', Gal: 'Gal', Eph: 'Eph',
  Php: 'Phil', Col: 'Col', '1Th': '1Thess', '2Th': '2Thess',
  '1Ti': '1Tim', '2Ti': '2Tim', Tit: 'Titus', Phm: 'Phlm', Heb: 'Heb',
  Jas: 'Jas', '1Pe': '1Pet', '2Pe': '2Pet', '1Jn': '1John',
  '2Jn': '2John', '3Jn': '3John', Jud: 'Jude', Rev: 'Rev',
}

const NT_OSIS = new Set([
  'Matt', 'Mark', 'Luke', 'John', 'Acts', 'Rom', '1Cor', '2Cor', 'Gal', 'Eph',
  'Phil', 'Col', '1Thess', '2Thess', '1Tim', '2Tim', 'Titus', 'Phlm', 'Heb',
  'Jas', '1Pet', '2Pet', '1John', '2John', '3John', 'Jude', 'Rev',
])

const FUNCTION_STRONGS = new Set([
  'G3588', 'G2532', 'G1161', 'G1063', 'G3361', 'G3756', 'G1519', 'G1722',
  'G1537', 'G4314', 'G1909', 'G5259', 'G1223', 'G4012', 'G2596', 'G3326',
  'G4862', 'G846', 'G3778', 'G1565', 'G3739', 'G5101', 'G2443', 'G5620',
  'G1063', 'G235', 'G3303', 'G3767', 'G1437', 'G1487', 'G5613', 'G2228',
  'H853', 'H834', 'H3588', 'H413', 'H5921', 'H4480', 'H854', 'H5973',
  'H3808', 'H408', 'H518', 'H176', 'H1571', 'H637', 'H1767', 'H3605',
])

export function normalizeStrongsId(raw) {
  const match = /([GH])0*(\d+)/i.exec(String(raw || ''))
  if (!match) return null
  const number = Number(match[2])
  if (!number) return null
  if (match[1].toUpperCase() === 'H' && number >= 9000) return null
  return `${match[1].toUpperCase()}${number}`
}

export function osisFromStepRef(ref) {
  const match = /^([1-3]?[A-Za-z]+)\.(\d+)\.(\d+)/.exec(String(ref || ''))
  if (!match) return null
  const book = STEP_BOOK_TO_OSIS[match[1]]
  if (!book) return null
  const verse = Number(match[3])
  if (!verse) return null
  return `${book}.${Number(match[2])}.${verse}`
}

export function isNewTestamentOsis(osis) {
  return NT_OSIS.has(String(osis || '').split('.')[0])
}

export function strongsFitTestament(id, osis) {
  const nt = isNewTestamentOsis(osis)
  if (nt) return String(id || '').startsWith('G')
  return String(id || '').startsWith('H')
}

export function isFunctionStrongs(id) {
  return FUNCTION_STRONGS.has(id)
}

function pushWord(bucket, id, gloss) {
  if (!id) return
  if (bucket.some((row) => row.id === id)) return
  bucket.push({ id, gloss: String(gloss || '').replace(/\s+/g, ' ').trim() })
}

export function parseTagntLine(line) {
  if (!/^[1-3]?[A-Za-z]+\.\d+\.\d+#/.test(line)) return null
  const cols = line.split('\t')
  const osis = osisFromStepRef(cols[0])
  if (!osis) return null
  const editions = cols[5] || ''
  if (editions && !/\bTR\b/.test(editions)) return null
  const id = normalizeStrongsId(cols[3] || cols[11] || '')
  if (!id || !id.startsWith('G')) return null
  return { osis, id, gloss: cols[2] || cols[9] || '' }
}

export function parseTahotLine(line) {
  if (!/^[1-3]?[A-Za-z]+\.\d+\.\d+#/.test(line)) return null
  const cols = line.split('\t')
  const osis = osisFromStepRef(cols[0])
  if (!osis) return null
  const ids = []
  for (const match of String(cols[4] || '').matchAll(/H0*\d+[A-Za-z]?/g)) {
    const id = normalizeStrongsId(match[0])
    if (id) ids.push(id)
  }
  if (!ids.length) return null
  return { osis, ids, gloss: cols[3] || '' }
}

export function addMappedWord(map, osis, id, gloss) {
  if (!osis || !id || !strongsFitTestament(id, osis)) return
  const bucket = map.get(osis) || []
  pushWord(bucket, id, gloss)
  map.set(osis, bucket)
}

export function verseWordsFromMaps(map) {
  const out = {}
  for (const [osis, words] of map) out[osis] = words
  return out
}
