export function scripturePath(raw) {
  if (typeof raw !== 'string') return ''
  if (!raw.startsWith('/bibles')) return ''
  if (raw.length > 300) return ''
  if (/[\s\\]|\.\.|:\/\//.test(raw)) return ''
  return raw
}

export async function handleScripture({ method, path, env = process.env, fetchImpl = fetch }) {
  if (method !== 'GET') return { status: 405, body: { error: 'Method not allowed' } }
  const safePath = scripturePath(path)
  const key = env.API_BIBLE_KEY || ''
  if (!safePath || !key) return { status: 503, body: { error: 'Scripture text is being read from the public translations.' } }

  const response = await fetchImpl(`https://rest.api.bible/v1${safePath}`, {
    headers: { 'api-key': key },
  })
  const text = await response.text()
  return { status: response.status, bodyText: text, contentType: 'application/json' }
}
