import { handleNotify } from '../server/notify.js'

export default async function handler(req, res) {
  try {
    const result = await handleNotify({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'That message could not be read.' })
  }
}
