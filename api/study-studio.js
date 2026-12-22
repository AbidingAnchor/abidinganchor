import { handleStudyStudioRequest } from '../server/studyStudio.js'
import { handleStudySync } from '../server/studySync.js'

export default async function handler(req, res) {
  if (req.query?.route === 'sync') {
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
    return
  }

  try {
    const result = await handleStudyStudioRequest({
      method: req.method,
      headers: req.headers,
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(503).json({ error: 'Study Studio is unavailable right now.' })
  }
}
