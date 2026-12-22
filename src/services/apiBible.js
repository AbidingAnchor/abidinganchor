/**
 * API.Bible catalog and chapter text. The provider key stays on the server.
 * When the server route is off, callers receive null and the reader uses the public translations.
 */

import { apiFetch } from '../utils/apiFetch'

/** Default KJV (API.Bible). Other languages: resolved via the server catalog or VITE_API_BIBLE_ID_* env. */
export const API_BIBLE_ID_BY_LANG = {
  en: 'de4e12af7f28f599-02',
  hi: '1e8ab327edbce67f-01',
}

function abbrevMatches(row, re) {
  const ab = row?.abbreviation
  const locals = [ab?.local, ab?.short, ab?.long].filter(Boolean).join(' ')
  const name = row?.name || row?.title || row?.description || ''
  return re.test(locals) || re.test(name)
}

/** Prefer HINIRV, then ERV-HI, then BSI; otherwise first Hindi bible in the catalog response. */
function pickPreferredHindiBibleId(rows) {
  if (!rows?.length) return null
  const prefs = [/HINIRV|IRVHin|IRV.*Hindi/i, /ERV-HI|ERV.*HI/i, /BSI|Bible Society of India/i]
  for (const re of prefs) {
    const hit = rows.find((r) => abbrevMatches(r, re))
    if (hit?.id) return hit.id
  }
  return rows[0]?.id || null
}

let scriptureProxy = 'unknown'

async function scriptureFetch(path) {
  if (scriptureProxy === 'off') return null
  const response = await apiFetch(`/api/scripture?path=${encodeURIComponent(path)}`)
  if (response.status === 503 || response.status === 404) {
    scriptureProxy = 'off'
    return null
  }
  scriptureProxy = 'ready'
  return response
}

const bibleIdCache = Object.create(null)

/**
 * Resolve bible id: env override per language, else catalog, else static map.
 */
export async function resolveBibleIdForLanguage(lang) {
  const code = String(lang).split(/[-_]/)[0].toLowerCase()
  if (bibleIdCache[code] !== undefined) return bibleIdCache[code]

  const envIds = {
    en: import.meta.env.VITE_API_BIBLE_ID_EN,
    es: import.meta.env.VITE_API_BIBLE_ID_ES,
    pt: import.meta.env.VITE_API_BIBLE_ID_PT,
    fr: import.meta.env.VITE_API_BIBLE_ID_FR,
    de: import.meta.env.VITE_API_BIBLE_ID_DE,
    hi: import.meta.env.VITE_API_BIBLE_ID_HI,
  }
  const envOverride = envIds[code] || import.meta.env.VITE_API_BIBLE_ID
  if (envOverride) {
    bibleIdCache[code] = envOverride
    return envOverride
  }

  const mapped = API_BIBLE_ID_BY_LANG[code]
  if (mapped) {
    bibleIdCache[code] = mapped
    return mapped
  }

  const iso = { en: 'eng', es: 'spa', pt: 'por', fr: 'fra', de: 'deu', hi: 'hin' }[code] || 'eng'
  try {
    const res = await scriptureFetch(`/bibles?language=${iso}`)
    if (!res) {
      bibleIdCache[code] = null
      return null
    }
    if (!res.ok) {
      bibleIdCache[code] = API_BIBLE_ID_BY_LANG.en
      return API_BIBLE_ID_BY_LANG.en
    }
    const json = await res.json()
    const rows = json.data || []
    const id =
      code === 'hi'
        ? pickPreferredHindiBibleId(rows) || rows[0]?.id || API_BIBLE_ID_BY_LANG.en
        : rows[0]?.id || API_BIBLE_ID_BY_LANG.en
    bibleIdCache[code] = id
    return id
  } catch {
    bibleIdCache[code] = API_BIBLE_ID_BY_LANG.en
    return API_BIBLE_ID_BY_LANG.en
  }
}

function parseVerseNumberFromId(verseId) {
  if (!verseId || typeof verseId !== 'string') return 0
  const parts = verseId.split('.')
  const n = parseInt(parts[parts.length - 1], 10)
  return Number.isFinite(n) ? n : 0
}

function stripTags(html) {
  if (!html) return ''
  if (typeof html !== 'string') return String(html)
  return html.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
}

/**
 * Fetch all verses for a chapter. Chapter id format: GEN.3
 */
export async function fetchApiBibleChapterVerses(bibleId, bookOsis, chapterNum) {
  const chapterId = `${bookOsis}.${chapterNum}`
  const res = await scriptureFetch(`/bibles/${encodeURIComponent(bibleId)}/chapters/${encodeURIComponent(chapterId)}/verses?content-type=json`)
  if (!res) return null
  if (!res.ok) {
    if (import.meta.env.DEV) console.warn('[apiBible] verses fetch failed:', res.status)
    return null
  }
  const json = await res.json()
  const rows = json.data || []
  return rows
    .map((v) => {
      const rawNum = v.number ?? parseVerseNumberFromId(v.id)
      const num = typeof rawNum === 'string' ? parseInt(rawNum, 10) : rawNum
      let text = ''
      if (typeof v.content === 'string') text = stripTags(v.content)
      else if (v.content && typeof v.content === 'object' && v.content.text) text = stripTags(v.content.text)
      else if (v.text) text = stripTags(v.text)
      return { verse: num, text }
    })
    .filter((x) => Number.isFinite(x.verse) && x.verse > 0 && x.text)
}
