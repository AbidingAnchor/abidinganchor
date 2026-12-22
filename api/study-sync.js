import { handleStudySync } from '../server/studySync.js'

export default async function handler(req, res) {
  try {
    const result = await handleStudySync({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(503).json({ error: 'Study notes cannot be opened right now.' })
  }
}
