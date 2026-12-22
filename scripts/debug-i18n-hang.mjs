import { readFileSync } from 'node:fs'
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
const flatEn = flatten(JSON.parse(readFileSync(path.join(root, 'en.json'), 'utf8')))
const unique = []
const seen = new Set()
for (const lang of langs) {
  const current = flatten(JSON.parse(readFileSync(path.join(root, `${lang}.json`), 'utf8')))
  for (const [key, value] of Object.entries(flatEn)) {
    if (key in current || typeof value !== 'string' || seen.has(value)) continue
    seen.add(value)
    unique.push(value)
  }
}
console.log(JSON.stringify({ count: unique.length, at280: unique[279], at281: unique[280], len281: unique[280]?.length }, null, 2))
