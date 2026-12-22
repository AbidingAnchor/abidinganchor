import { handleStudyStudioRequest } from '../../server/studyStudio.js'

export async function handler(event) {
  try {
    const result = await handleStudyStudioRequest({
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
      body: JSON.stringify({ error: 'Study Studio is unavailable right now.' }),
    }
  }
}
