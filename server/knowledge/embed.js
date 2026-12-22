/** Local hashed n-gram embedding. No download and no paid API. */
export const EMBEDDING_MODEL = 'local-hash-384'
export const EMBEDDING_DIMENSIONS = 384

const QUERY_ALIASES = {
  bronze: ['brass', 'brasen'],
  brass: ['bronze', 'brasen'],
  brasen: ['bronze', 'brass'],
  serpent: ['serpents'],
  love: ['loved', 'loveth'],
  loved: ['love'],
}

const STOP = new Set(['the', 'and', 'of', 'to', 'in', 'for', 'an', 'is', 'my', 'his', 'he', 'that', 'with', 'from', 'by', 'as', 'on', 'it', 'be', 'are', 'was', 'were', 'shall', 'not', 'when', 'where', 'what', 'does', 'mean', 'how', 'who', 'why', 'which', 'into', 'about'])

export function tokenize(text, { expand = false } = {}) {
  const tokens = String(text || '')
    .toLowerCase()
    .replace(/['’]/g, '')
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1 && !STOP.has(token))
  if (!expand) return tokens
  const out = []
  for (const token of tokens) {
    out.push(token)
    for (const alias of QUERY_ALIASES[token] || []) out.push(alias)
  }
  return out
}

function mix(hash, text) {
  let h = hash >>> 0
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

export function embedTokens(tokens) {
  const vector = new Float32Array(EMBEDDING_DIMENSIONS)
  for (let i = 0; i < tokens.length; i += 1) {
    const unigram = mix(2166136261, tokens[i])
    vector[unigram % EMBEDDING_DIMENSIONS] += unigram & 1 ? 1 : -1
    if (i + 1 < tokens.length) {
      const bigram = mix(unigram, ` ${tokens[i + 1]}`)
      vector[bigram % EMBEDDING_DIMENSIONS] += bigram & 1 ? 0.5 : -0.5
    }
  }
  let norm = 0
  for (const value of vector) norm += value * value
  norm = Math.sqrt(norm)
  if (norm > 0) {
    for (let i = 0; i < vector.length; i += 1) vector[i] /= norm
  }
  return vector
}

export function embedText(text, options) {
  return embedTokens(tokenize(text, options))
}

export function cosine(left, right) {
  let sum = 0
  for (let i = 0; i < left.length; i += 1) sum += left[i] * right[i]
  return sum
}
