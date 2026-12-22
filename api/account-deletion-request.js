import { handleDeletionRequest } from '../server/accountCenter.js'

export default async function handler(req, res) {
  try {
    const result = await handleDeletionRequest({ method: req.method, body: req.body, env: process.env })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'That request could not be read.' })
  }
}