import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = ['es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']
const cacheFile = path.join(process.env.TEMP, 'aa-i18n-cache.json')
const cache = JSON.parse(readFileSync(cacheFile, 'utf8'))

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
  return tokens.reduce((value, token, index) => value.replaceAll(`PH${index}X`, token), String(text || ''))
}

async function translate(text, lang) {
  const key = `${lang}::${text}`
  if (cache[key] && cache[key] !== text) return cache[key]
  const pair = lang === 'zh' ? 'zh-CN' : lang
  const { protectedText, tokens } = protectPlaceholders(text)
  for (let attempt = 0; attempt < 4; attempt += 1) {
    try {
      const google = await withTimeout(fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${pair}&dt=t&q=${encodeURIComponent(protectedText)}`), 8000)
      if (google.ok) {
        const body = await google.json()
        const translated = restorePlaceholders((body?.[0] || []).map((part) => part?.[0] || '').join('').trim(), tokens)
        if (translated && translated !== text) {
          cache[key] = translated
          return translated
        }
      }
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)))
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
  for (const [key, value] of Object.entries(flatEn)) {
    if (typeof value !== 'string' || current[key] !== value || value.length <= 2) continue
    const translated = await translate(value, lang)
    if (translated && translated !== value) {
      setPath(bundle, key, translated)
      changed += 1
    }
    await new Promise((resolve) => setTimeout(resolve, 120))
  }
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  writeFileSync(cacheFile, JSON.stringify(cache))
  console.log(`${lang} updated ${changed}`)
}
