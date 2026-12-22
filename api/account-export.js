import { handleAccountExport } from '../server/accountCenter.js'

export default async function handler(req, res) {
  try {
    const result = await handleAccountExport({ method: req.method, headers: req.headers || {}, env: process.env })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'That request could not be read.' })
  }
}
