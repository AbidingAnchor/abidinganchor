import { handleHeartRequest } from '../../server/knowledge/heart.js'

export async function handler(event) {
  try {
    const result = await handleHeartRequest({
      method: event.httpMethod,
      body: event.body || '{}',
    })
    return {
      statusCode: result.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(result.body),
    }
  } catch {
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'That study note is unavailable right now.', ai: false }),
    }
  }
}
