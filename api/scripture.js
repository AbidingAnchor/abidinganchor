import { handleScripture } from '../server/scriptureProxy.js'

export default async function handler(req, res) {
  try {
    const result = await handleScripture({
      method: req.method,
      path: req.query?.path || '',
    })
    if (result.bodyText != null) {
      res.status(result.status).setHeader('Content-Type', result.contentType || 'application/json')
      res.send(result.bodyText)
      return
    }
    res.status(result.status).json(result.body)
  } catch {
    res.status(503).json({ error: 'Scripture text is being read from the public translations.' })
  }
}
