import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = ['es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']
const cacheFile = path.resolve(process.env.TEMP || '.', 'aa-i18n-cache.json')

function flatten(obj, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(obj || {})) {
    const next = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, next, out)
    else out[next] = value
  }
  return out
}

function setPath(target, dotted, value) {
  const parts = dotted.split('.')
  let cursor = target
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i]
    if (!cursor[part] || typeof cursor[part] !== 'object' || Array.isArray(cursor[part])) cursor[part] = {}
    cursor = cursor[part]
  }
  cursor[parts[parts.length - 1]] = value
}

function loadCache() {
  try {
    return JSON.parse(readFileSync(cacheFile, 'utf8'))
  } catch {
    return {}
  }
}

const cache = loadCache()
const english = JSON.parse(readFileSync(path.join(root, 'en.json'), 'utf8'))
const flatEn = flatten(english)

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ])
}

function protectPlaceholders(text) {
  const tokens = []
  const protectedText = String(text).replace(/\{\{[^}]+\}\}/g, (match) => {
    tokens.push(match)
    return `PH${tokens.length - 1}X`
  })
  return { protectedText, tokens }
}

function restorePlaceholders(text, tokens) {
  return tokens.reduce((value, token, index) => value.replaceAll(`PH${index}X`, token), text)
}

async function translate(text, lang) {
  const key = `${lang}::${text}`
  if (cache[key]) return cache[key]
  const pair = lang === 'zh' ? 'zh-CN' : lang
  const { protectedText, tokens } = protectPlaceholders(text)
  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      const google = await withTimeout(fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${pair}&dt=t&q=${encodeURIComponent(protectedText)}`), 8000)
      if (google.ok) {
        const body = await google.json()
        const translated = restorePlaceholders((body?.[0] || []).map((part) => part?.[0] || '').join('').trim(), tokens)
        if (translated) {
          cache[key] = translated
          return translated
        }
      }
    } catch {
      /* try the next translator */
    }
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(protectedText.slice(0, 450))}&langpair=en|${pair}`
    const response = await withTimeout(fetch(url), 8000)
    if (response.status === 429) {
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)))
      continue
    }
    if (!response.ok) continue
    const body = await response.json()
    const translated = restorePlaceholders(String(body?.responseData?.translatedText || '').trim(), tokens)
    if (!translated || /MYMEMORY WARNING|QUOTA/i.test(translated)) {
      await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)))
      continue
    }
    cache[key] = translated
    return translated
  }
  cache[key] = text
  return text
}

const unique = new Map()
for (const lang of langs) {
  const current = flatten(JSON.parse(readFileSync(path.join(root, `${lang}.json`), 'utf8')))
  for (const [key, value] of Object.entries(flatEn)) {
    if (key in current) continue
    if (typeof value !== 'string') continue
    if (!unique.has(value)) unique.set(value, [])
    unique.get(value).push({ lang, key })
  }
}

const entries = [...unique.entries()]
console.log(`unique strings ${entries.length}`)
let done = 0
for (const [text, targets] of entries) {
  const langsNeeded = [...new Set(targets.map((item) => item.lang))]
  for (const lang of langsNeeded) {
    const cached = Boolean(cache[`${lang}::${text}`])
    await translate(text, lang)
    if (!cached) await new Promise((resolve) => setTimeout(resolve, 80))
  }
  done += 1
  writeFileSync(cacheFile, JSON.stringify(cache))
  if (done % 20 === 0) console.log(`translated ${done}/${entries.length}`)
}
writeFileSync(cacheFile, JSON.stringify(cache))

for (const lang of langs) {
  const file = path.join(root, `${lang}.json`)
  const bundle = JSON.parse(readFileSync(file, 'utf8'))
  const current = flatten(bundle)
  let added = 0
  for (const [key, value] of Object.entries(flatEn)) {
    if (key in current) continue
    const next = typeof value === 'string' ? (cache[`${lang}::${value}`] || value) : value
    setPath(bundle, key, next)
    added += 1
  }
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  console.log(`${lang} added ${added}`)
}
