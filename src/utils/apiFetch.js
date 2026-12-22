import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { apiUrl, ensureApiBase } from './apiUrl'
import { parseApiPayload } from './apiJson'

function headerMap(headers = {}) {
  const next = {}
  Object.entries(headers || {}).forEach(([key, value]) => {
    if (value != null) next[key] = String(value)
  })
  return next
}

function wrapNativeResponse(result) {
  const headers = result?.headers || {}
  const contentType = headers['Content-Type'] || headers['content-type'] || ''
  const payload = result?.data
  return {
    ok: result.status >= 200 && result.status < 300,
    status: result.status,
    headers: {
      get(name) {
        const key = Object.keys(headers).find((item) => item.toLowerCase() === String(name).toLowerCase())
        return key ? headers[key] : ''
      },
    },
    _payload: payload,
    async text() {
      return typeof payload === 'string' ? payload : JSON.stringify(payload ?? {})
    },
    async json() {
      return parseApiPayload(payload, contentType)
    },
  }
}

export async function apiFetch(path, options = {}) {
  await ensureApiBase()
  const url = /^https?:\/\//i.test(path) ? path : apiUrl(path)
  if (Capacitor.isNativePlatform()) {
    let data = options.body
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data)
      } catch {
        /* Keep a plain string body. */
      }
    }
    const result = await CapacitorHttp.request({
      url,
      method: String(options.method || 'GET').toUpperCase(),
      headers: headerMap(options.headers),
      data,
    })
    return wrapNativeResponse(result)
  }
  return fetch(url, options)
}
