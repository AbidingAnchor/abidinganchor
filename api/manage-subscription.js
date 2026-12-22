import Stripe from 'stripe'
import { handleManageSubscription } from '../server/accountCenter.js'

export default async function handler(req, res) {
  try {
    const secret = process.env.STRIPE_SECRET_KEY || ''
    if (secret.startsWith('sk_live_')) {
      res.status(503).json({ error: 'Live billing is not available from this server.' })
      return
    }
    const stripe = secret ? new Stripe(secret) : null
    const result = await handleManageSubscription({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
      env: process.env,
      stripe,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'That request could not be read.' })
  }
}
