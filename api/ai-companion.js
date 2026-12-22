import { handleAiCompanionRequest } from '../server/aiCompanion.js'

export default async function handler(req, res) {
  try {
    const result = await handleAiCompanionRequest({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'That study request could not be read.' })
  }
}
