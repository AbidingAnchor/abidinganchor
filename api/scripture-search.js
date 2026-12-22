import { handleScriptureSearch } from '../server/knowledge/scriptureSearch.js'

export default async function handler(req, res) {
  try {
    const result = await handleScriptureSearch({
      method: req.method,
      url: req.url,
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(503).json({ error: 'Scripture search is unavailable.', ai: false })
  }
}
