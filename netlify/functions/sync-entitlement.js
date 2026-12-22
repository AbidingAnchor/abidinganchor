import { handleSyncEntitlement } from '../../server/entitlements.js'

export async function handler(event) {
  try {
    const result = await handleSyncEntitlement({
      method: event.httpMethod,
      headers: event.headers || {},
      body: event.body || '{}',
    })
    return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(result.body) }
  } catch {
    return { statusCode: 400, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'The store could not be confirmed.' }) }
  }
}
