import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = ['es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']
const cacheFile = path.join(process.env.TEMP, 'aa-i18n-cache.json')
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {}

const skipExact = new Set([
  'ABIDING ANCHOR',
  'AbidingAnchor',
  'AbidingAnchor 🕊️',
  'AbidingAnchor Logo',
  'https://abidinganchor.netlify.app',
  'abidinganchor.netlify.app',
  'abidinganchor-daily-verse.png',
  '$49.99',
  'KJV',
  'WEB',
  'ASV',
  'OEB',
  'WEBBE',
  'BBE',
  'Darby',
  '© 2026 AbidingAnchor Ministry',
  'v1.2.0 – Major Update',
])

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

function protectPlaceholders(text) {
  const tokens = []
  const protectedText = String(text).replace(/\{\{[^}]+\}\}/g, (match) => {
    tokens.push(match)
    return `PH${tokens.length - 1}X`
  })
  return { protectedText, tokens }
}

function restorePlaceholders(text, tokens) {
  return tokens.reduce((value, token, index) => value.replaceAll(`PH${index}X`, token), String(text || ''))
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function translate(text, lang) {
  const key = `${lang}::${text}`
  if (cache[key] && cache[key] !== text) return cache[key]
  const pair = lang === 'zh' ? 'zh-CN' : lang
  const { protectedText, tokens } = protectPlaceholders(text)
  for (let attempt = 0; attempt < 8; attempt += 1) {
    try {
      const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=en&tl=${pair}&q=${encodeURIComponent(protectedText)}`
      const response = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
      if (response.status === 429) {
        await sleep(4000 * (attempt + 1))
        continue
      }
      if (!response.ok) {
        await sleep(800 * (attempt + 1))
        continue
      }
      const body = await response.json()
      const raw = Array.isArray(body) ? (typeof body[0] === 'string' ? body[0] : body[0]?.[0]) : ''
      const translated = restorePlaceholders(String(raw || '').trim(), tokens)
      if (translated && translated !== text) {
        cache[key] = translated
        return translated
      }
      return text
    } catch {
      await sleep(1000 * (attempt + 1))
    }
  }
  return cache[key] || text
}

const english = JSON.parse(readFileSync(path.join(root, 'en.json'), 'utf8'))
const flatEn = flatten(english)

for (const lang of langs) {
  const file = path.join(root, `${lang}.json`)
  const bundle = JSON.parse(readFileSync(file, 'utf8'))
  const current = flatten(bundle)
  let changed = 0
  let skipped = 0
  for (const [key, value] of Object.entries(flatEn)) {
    if (typeof value !== 'string' || current[key] !== value || value.length <= 2) continue
    if (skipExact.has(value) || /^https?:\/\//.test(value) || /^\$[0-9]/.test(value)) {
      skipped += 1
      continue
    }
    const translated = await translate(value, lang)
    if (translated && translated !== value) {
      setPath(bundle, key, translated)
      changed += 1
    }
    await sleep(180)
  }
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  writeFileSync(cacheFile, JSON.stringify(cache))
  console.log(`${lang} updated ${changed} skipped ${skipped}`)
}
