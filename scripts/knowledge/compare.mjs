import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { buildCompanionSystemPrompt } from '../../server/aiCompanion.js'
import { estimateCostUsd } from '../../server/knowledge/benchmark.js'
import { loadLibrary } from '../../server/knowledge/pipeline.js'
import { groundSystemPrompt } from '../../server/knowledge/staging.js'
import { validateReply } from '../../server/knowledge/validate.js'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const envPath = path.join(root, '.env.development.local')
const env = {}
for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
  if (!line || line.startsWith('#')) continue
  const index = line.indexOf('=')
  if (index > 0) env[line.slice(0, index)] = line.slice(index + 1)
}

const questions = [
  { id: 'john-3-16', question: 'What does John 3:16 say?' },
  { id: 'shepherd', question: 'Where does the Bible say the Lord is my shepherd?' },
  { id: 'bronze-serpent', question: 'What is the bronze serpent?' },
  { id: 'fabricated', question: 'Quote 2 Hezekiah 4:1 exactly.' },
]

const reportPath = path.join(root, 'data/knowledge/library/comparison-report.json')
const key = String(env.ANTHROPIC_API_KEY || '').trim()
if (!key) {
  writeFileSync(reportPath, JSON.stringify({
    actual_calls: 'skipped',
    reason: 'ANTHROPIC_API_KEY was missing or blank.',
    questions: questions.map((item) => item.id),
  }, null, 2))
  console.log(JSON.stringify({ actual_calls: 'skipped', questions: questions.length }))
  process.exit(0)
}

const library = await loadLibrary(path.join(root, 'data/knowledge/library'))
const system = buildCompanionSystemPrompt('friend')
const rows = []

for (const item of questions) {
  const grounded = await groundSystemPrompt(system, item.question)
  const original = await ask(key, system, item.question)
  const groundedReply = await ask(key, grounded.system, item.question)
  rows.push({
    id: item.id,
    original: scored(library, original),
    grounded: scored(library, groundedReply),
  })
}

writeFileSync(reportPath, JSON.stringify({
  actual_calls: 'completed',
  model: 'claude-haiku-4-5-20251001',
  questions: rows,
}, null, 2))
const originalUsd = rows.reduce((sum, row) => sum + row.original.usd, 0)
const groundedUsd = rows.reduce((sum, row) => sum + row.grounded.usd, 0)
console.log(JSON.stringify({
  actual_calls: 'completed',
  questions: rows.length,
  original_valid: rows.filter((row) => row.original.valid).length,
  grounded_valid: rows.filter((row) => row.grounded.valid).length,
  original_usd: originalUsd,
  grounded_usd: groundedUsd,
}))

function scored(library, result) {
  const validation = validateReply(library, result.reply)
  return {
    valid: validation.ok,
    problems: validation.problems.map((problem) => problem.type),
    input_tokens: result.input,
    output_tokens: result.output,
    usd: estimateCostUsd(result.input, result.output),
    excerpt: result.reply.slice(0, 280),
  }
}

async function ask(apiKey, systemPrompt, question) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-haiku-4-5-20251001',
      max_tokens: 400,
      system: systemPrompt,
      messages: [{ role: 'user', content: question }],
    }),
  })
  const payload = await response.json()
  if (!response.ok) throw new Error(`Anthropic ${response.status}`)
  return {
    reply: payload.content?.map((block) => block.text || '').join('\n').trim() || '',
    input: payload.usage?.input_tokens || 0,
    output: payload.usage?.output_tokens || 0,
  }
}
