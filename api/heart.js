import { handleHeartRequest } from '../server/knowledge/heart.js'

export default async function handler(req, res) {
  try {
    const result = await handleHeartRequest({
      method: req.method,
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(503).json({ error: 'That study note is unavailable right now.', ai: false })
  }
}
