import { handleStudySync } from '../../server/studySync.js'

export async function handler(event) {
  try {
    const result = await handleStudySync({
      method: event.httpMethod,
      headers: event.headers || {},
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
      body: JSON.stringify({ error: 'Study notes cannot be opened right now.' }),
    }
  }
}
