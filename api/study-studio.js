import { handleStudyStudioRequest } from '../server/studyStudio.js'

export default async function handler(req, res) {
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
