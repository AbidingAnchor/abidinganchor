/** Published Claude Haiku 4.5 list price in USD per million tokens. Not an invoice. */
export const HAIKU_45_USD_PER_MILLION = {
  input: 1,
  output: 5,
}

export const COMPANION_MODEL = 'claude-haiku-4-5-20251001'

function wholeTokens(value) {
  const number = Number(value)
  if (!Number.isFinite(number) || number < 0) return null
  return Math.round(number)
}

/**
 * Counts and cost only. The returned row has no prompt, reply, or summary.
 * cost_micro_usd uses the published list price: one input token is 1 micro-USD,
 * one output token is 5 micro-USD.
 */
export function metricRowFromProvider(data, { userId, messageCount } = {}) {
  const input = wholeTokens(data?.usage?.input_tokens)
  const output = wholeTokens(data?.usage?.output_tokens)
  if (!userId || input == null || output == null) return null
  const count = wholeTokens(messageCount)
  return {
    user_id: userId,
    model: COMPANION_MODEL,
    input_tokens: input,
    output_tokens: output,
    cost_micro_usd: input * HAIKU_45_USD_PER_MILLION.input + output * HAIKU_45_USD_PER_MILLION.output,
    message_count: count == null ? null : count,
  }
}

export function costUsdFromMicro(costMicroUsd) {
  return Number(costMicroUsd || 0) / 1_000_000
}
