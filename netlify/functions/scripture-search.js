import { handleScriptureSearch } from '../../server/knowledge/scriptureSearch.js'

export async function handler(event) {
  try {
    const result = await handleScriptureSearch({
      method: event.httpMethod,
      url: event.rawUrl || event.path,
      body: event.body,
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
      body: JSON.stringify({ error: 'Scripture search is unavailable.', ai: false }),
    }
  }
}
