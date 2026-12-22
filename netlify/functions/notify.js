import { handleNotify } from '../../server/notify.js'

export async function handler(event) {
  try {
    const result = await handleNotify({
      method: event.httpMethod,
      headers: event.headers || {},
      body: event.body || '{}',
    })
    return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(result.body) }
  } catch {
    return { statusCode: 400, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'That message could not be read.' }) }
  }
}
