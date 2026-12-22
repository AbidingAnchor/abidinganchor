import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const remaining = JSON.parse(readFileSync(path.join(process.env.TEMP, 'aa-untranslated.json'), 'utf8'))
const en = JSON.parse(readFileSync('src/locales/en.json', 'utf8'))
function flatten(obj, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(obj || {})) {
    const next = prefix ? `${prefix}.${key}` : key
    if (value && typeof value === 'object' && !Array.isArray(value)) flatten(value, next, out)
    else out[next] = value
  }
  return out
}
const flat = flatten(en)
const unique = [...new Set(Object.values(remaining).flat().map((key) => flat[key]).filter(Boolean))]
writeFileSync(path.join(process.env.TEMP, 'aa-remaining-english.json'), JSON.stringify(unique, null, 2))
console.log(unique.length)
