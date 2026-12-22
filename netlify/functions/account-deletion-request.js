import { handleDeletionRequest } from '../../server/accountCenter.js'

export async function handler(event) {
  try {
    const result = await handleDeletionRequest({
      method: event.httpMethod,
      body: event.body || '{}',
      env: process.env,
    })
    return {
      statusCode: result.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(result.body),
    }
  } catch {
    return {
      statusCode: 400,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'That request could not be read.' }),
    }
  }
}
