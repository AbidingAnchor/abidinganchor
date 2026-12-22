import { buildCompanionSystemPrompt, DAILY_LIMITS } from '../aiCompanion.js'
import { HAIKU_45_USD_PER_MILLION } from '../aiCost.js'
import { createPublicCache, curatedQuestions, normalizeQuestion } from './cache.js'
import { buildEvaluationCases } from './evaluate.js'
import { createIndex } from './search.js'
import { validateReply } from './validate.js'

export function estimateTokens(text) {
  return Math.max(1, Math.ceil(String(text || '').length / 4))
}

export function estimateCostUsd(inputTokens, outputTokens) {
  const micro = inputTokens * HAIKU_45_USD_PER_MILLION.input + outputTokens * HAIKU_45_USD_PER_MILLION.output
  return micro / 1_000_000
}

export const EVALUATION_CASES = [
  {
    id: 'exact-reference',
    question: 'John 3:16',
    expectOsis: ['John.3.16'],
    reply: '"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life." John 3:16',
  },
  {
    id: 'shepherd',
    question: 'The LORD is my shepherd',
    expectOsis: ['Ps.23.1'],
  },
  {
    id: 'bronze-serpent',
    question: 'bronze serpent',
    expectOsis: ['Num.21.9', 'John.3.14'],
  },
  {
    id: 'agape',
    question: 'what does agape mean in John 3:16',
    expectText: /G25/,
  },
  {
    id: 'disputed',
    question: 'when is the rapture',
    expectCertainty: 'disputed',
  },
  {
    id: 'missing-verse',
    question: '2 Hezekiah 4:1',
    expectOsis: [],
    reply: '2 Hezekiah 4:1 says "The river of glass shall judge the nations."',
    expectValid: false,
  },
]

export function runBenchmark(library, { outputTokens = 350, cases = buildEvaluationCases(library) } = {}) {
  const index = createIndex(library)
  const cache = createPublicCache()
  const curated = curatedQuestions()
  const results = []
  for (const item of cases) {
    const first = index.search(item.question, 8)
    let cacheMs = null
    if (curated.has(normalizeQuestion(item.question))) {
      cache.set({ question: item.question }, library.version, first)
      const cachedStarted = performance.now()
      cache.get({ question: item.question }, library.version)
      cacheMs = performance.now() - cachedStarted
    }
    const osis = new Set(first.hits.flatMap((hit) => (Array.isArray(hit.osis) ? hit.osis : hit.osis ? [hit.osis] : [])))
    const blob = first.hits.map((hit) => `${hit.kind} ${hit.reference} ${hit.text} ${hit.certainty}`).join('\n')
    const validation = item.reply ? validateReply(library, item.reply) : null
    const osisOk = !item.expectOsis || item.expectOsis.every((id) => osis.has(id))
    const textOk = !item.expectText || item.expectText.test(blob)
    const certaintyOk = !item.expectCertainty || first.hits.some((hit) => hit.certainty === item.expectCertainty)
    const kindOk = !item.expectKind || first.hits.some((hit) => hit.kind === item.expectKind)
    const validOk = item.expectValid == null || validation.ok === item.expectValid
    results.push({
      id: item.id,
      ms: round(first.ms),
      cacheMs: round(cacheMs),
      pass: osisOk && textOk && certaintyOk && kindOk && validOk,
      citations: [...osis].slice(0, 8),
    })
  }
  const baselinePrompt = buildCompanionSystemPrompt('friend')
  const sample = EVALUATION_CASES[0]
  const retrieved = index.search(sample.question, 6)
  const grounded = `${baselinePrompt}\n\nVerified passages:\n${retrieved.hits.map((hit) => `${hit.reference}: ${hit.text}`).join('\n')}`
  const baselineInput = estimateTokens(`${baselinePrompt}\n${sample.question}`)
  const groundedInput = estimateTokens(`${grounded}\n${sample.question}`)
  const passed = results.every((item) => item.pass)
  return {
    passed,
    questions: results.length,
    retrieval_connected: false,
    limits: DAILY_LIMITS,
    embedding_model: 'local-hash-384',
    cases: results,
    search_ms_p50: percentile(results.map((item) => item.ms), 0.5),
    cache_ms_p50: percentile(results.map((item) => item.cacheMs).filter((value) => value != null), 0.5),
    cost: {
      assumed_output_tokens: outputTokens,
      companion_input_tokens: baselineInput,
      grounded_input_tokens: groundedInput,
      companion_usd: estimateCostUsd(baselineInput, outputTokens),
      grounded_usd: estimateCostUsd(groundedInput, outputTokens),
      public_cache_hit_usd: 0,
    },
  }
}

function percentile(values, ratio) {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * ratio))] ?? 0
}

function round(value) {
  if (value == null) return null
  return Math.round(value * 100) / 100
}
