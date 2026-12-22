export function looksLikeHtml(text, contentType = '') {
  const raw = String(text || '')
  return /text\/html/i.test(String(contentType || '')) || /^\s*</.test(raw)
}

export function parseApiPayload(payload, contentType = '') {
  if (payload && typeof payload === 'object' && !Array.isArray(payload) && !looksLikeHtml('', contentType)) {
    return payload
  }
  const raw = typeof payload === 'string' ? payload : JSON.stringify(payload ?? '')
  if (looksLikeHtml(raw, contentType)) {
    const error = new Error('The server did not return a usable response.')
    error.code = 'html'
    throw error
  }
  try {
    return JSON.parse(raw || '{}')
  } catch {
    const error = new Error('The server did not return a usable response.')
    error.code = 'invalid-json'
    throw error
  }
}

export async function readApiJson(response) {
  const contentType = response?.headers?.get?.('content-type') || ''
  if (response && Object.prototype.hasOwnProperty.call(response, '_payload')) {
    return parseApiPayload(response._payload, contentType)
  }
  const text = await response.text()
  return parseApiPayload(text, contentType)
}
