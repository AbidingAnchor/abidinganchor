import Stripe from 'stripe'
import { handleAccountDelete, handleAccountExport, handleDeletionRequest } from '../server/accountCenter.js'

function buildStripe() {
  const secret = process.env.STRIPE_SECRET_KEY || ''
  return secret ? new Stripe(secret) : null
}

export default async function handler(req, res) {
  const route = req.query?.route || ''
  try {
    if (route === 'delete') {
      const result = await handleAccountDelete({
        method: req.method,
        headers: req.headers || {},
        body: req.body,
        env: process.env,
        stripe: buildStripe(),
      })
      res.status(result.status).json(result.body)
      return
    }
    if (route === 'deletion-request') {
      const result = await handleDeletionRequest({ method: req.method, body: req.body, env: process.env })
      res.status(result.status).json(result.body)
      return
    }
    if (route === 'export') {
      const result = await handleAccountExport({ method: req.method, headers: req.headers || {}, env: process.env })
      res.status(result.status).json(result.body)
      return
    }
    res.status(404).json({ error: 'Unknown account route.' })
  } catch {
    res.status(400).json({ error: 'That request could not be read.' })
  }
}
