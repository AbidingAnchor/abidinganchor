import { fetchBibleProjectVideos } from '../src/lib/youtubeBibleProject.js'

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }
  const key = process.env.YOUTUBE_API_KEY
  if (!key) {
    res.status(503).json({ error: 'Videos are unavailable right now.' })
    return
  }
  try {
    const videos = await fetchBibleProjectVideos(key)
    res.status(200).json({ videos })
  } catch {
    res.status(502).json({ error: 'Videos are unavailable right now.' })
  }
}
