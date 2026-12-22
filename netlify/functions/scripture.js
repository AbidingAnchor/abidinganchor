import { handleScripture } from '../../server/scriptureProxy.js'

export async function handler(event) {
  try {
    const params = new URLSearchParams(event.rawQuery || event.queryStringParameters && Object.entries(event.queryStringParameters).map(([key, value]) => `${key}=${value}`).join('&') || '')
    const result = await handleScripture({
      method: event.httpMethod,
      path: event.queryStringParameters?.path || params.get('path') || '',
    })
    if (result.bodyText != null) {
      return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: result.bodyText }
    }
    return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(result.body) }
  } catch {
    return { statusCode: 503, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Scripture text is being read from the public translations.' }) }
  }
}
