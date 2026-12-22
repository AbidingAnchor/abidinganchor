import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { handleStripeWebhook } from '../server/stripeWebhook.js'

export const config = { api: { bodyParser: false } }

async function rawBody(req) {
  if (typeof req.body === 'string' || Buffer.isBuffer(req.body)) return req.body
  if (req.body && typeof req.body === 'object') return null
  const chunks = []
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk))
  return Buffer.concat(chunks)
}

export default async function handler(req, res) {
  const secret = process.env.STRIPE_SECRET_KEY
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  if (!secret || !url || !key) {
    res.status(503).json({ error: 'Webhook storage is not ready.' })
    return
  }
  const result = await handleStripeWebhook({
    method: req.method,
    rawBody: await rawBody(req),
    signature: req.headers['stripe-signature'],
    env: process.env,
    stripe: new Stripe(secret),
    supabase: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  })
  res.status(result.status).json(result.body)
}
