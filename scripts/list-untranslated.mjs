import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = ['es', 'pt', 'fr', 'de', 'tl', 'ko', 'hi', 'it', 'ru', 'ro', 'zh']
function flatten(obj, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(obj || {})) {
    const next = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, next, out)
    else out[next] = value
  }
  return out
}
const en = flatten(JSON.parse(readFileSync(path.join(root, 'en.json'), 'utf8')))
const remaining = {}
for (const lang of langs) {
  const current = flatten(JSON.parse(readFileSync(path.join(root, `${lang}.json`), 'utf8')))
  remaining[lang] = Object.keys(en).filter((key) => current[key] === en[key] && String(en[key]).length > 2)
}
writeFileSync(path.join(process.env.TEMP, 'aa-untranslated.json'), JSON.stringify(remaining, null, 2))
console.log(JSON.stringify(Object.fromEntries(Object.entries(remaining).map(([lang, keys]) => [lang, keys.length]))))
