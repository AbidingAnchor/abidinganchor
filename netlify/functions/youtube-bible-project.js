import { fetchBibleProjectVideos } from '../../src/lib/youtubeBibleProject.js'

export async function handler(event) {
  if (event.httpMethod !== 'GET') {
    return { statusCode: 405, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Method not allowed' }) }
  }
  const key = process.env.YOUTUBE_API_KEY
  if (!key) {
    return { statusCode: 503, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Videos are unavailable right now.' }) }
  }
  try {
    const videos = await fetchBibleProjectVideos(key)
    return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ videos }) }
  } catch {
    return { statusCode: 502, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Videos are unavailable right now.' }) }
  }
}
