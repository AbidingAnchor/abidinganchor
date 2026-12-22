import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const pages = JSON.parse(readFileSync('scripts/settings-pages-i18n.json', 'utf8')).en
const langs = ['en', 'es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']
const cacheFile = path.resolve(process.env.TEMP || '.', 'aa-settings-pages-i18n-cache.json')
const keepExact = new Set([
  'priceMonthly',
  'priceLifetime',
  'typeDelete',
])

function loadCache() {
  try {
    return JSON.parse(readFileSync(cacheFile, 'utf8'))
  } catch {
    return {}
  }
}

const cache = loadCache()

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms)),
  ])
}

function protectPlaceholders(text) {
  const tokens = []
  const protectedText = String(text).replace(/\{\{[^}]+\}\}|\$\d+\.\d+|DELETE|Google Play|Stripe|Abiding Anchor|Study Studio|Bible Companion|Anchored Together|Founder/g, (match) => {
    tokens.push(match)
    return `PH${tokens.length - 1}X`
  })
  return { protectedText, tokens }
}

function restorePlaceholders(text, tokens) {
  return tokens.reduce((value, token, index) => value.replaceAll(`PH${index}X`, token), String(text || ''))
}

async function translate(text, lang) {
  if (lang === 'en') return text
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
        if (translated) {
          cache[key] = translated
          return translated
        }
      }
    } catch {
      /* retry */
    }
    await new Promise((resolve) => setTimeout(resolve, 400 * (attempt + 1)))
  }
  return cache[key] || text
}

for (const lang of langs) {
  const file = path.join(root, `${lang}.json`)
  const bundle = JSON.parse(readFileSync(file, 'utf8'))
  bundle.settings = bundle.settings || {}
  const next = {}
  for (const [key, value] of Object.entries(pages)) {
    next[key] = keepExact.has(key) ? value : await translate(value, lang)
    if (lang !== 'en') await new Promise((resolve) => setTimeout(resolve, 80))
  }
  bundle.settings.pages = next
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  writeFileSync(cacheFile, JSON.stringify(cache))
  console.log(`${lang} settings.pages ${Object.keys(next).length}`)
}
