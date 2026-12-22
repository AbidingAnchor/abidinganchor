import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const root = path.resolve('src/locales')
const langs = process.argv.slice(2)
const cache = JSON.parse(readFileSync(path.join(process.env.TEMP, 'aa-i18n-cache.json'), 'utf8'))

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

const english = JSON.parse(readFileSync(path.join(root, 'en.json'), 'utf8'))
const flatEn = flatten(english)
const report = {}

for (const lang of langs) {
  const file = path.join(root, `${lang}.json`)
  const bundle = JSON.parse(readFileSync(file, 'utf8'))
  const current = flatten(bundle)
  let changed = 0
  for (const [key, value] of Object.entries(flatEn)) {
    if (typeof value !== 'string' || current[key] !== value) continue
    const cached = cache[`${lang}::${value}`]
    if (cached && cached !== value) {
      setPath(bundle, key, cached)
      changed += 1
    }
  }
  writeFileSync(file, `${JSON.stringify(bundle, null, 2)}\n`)
  report[lang] = changed
}

console.log(JSON.stringify(report))
