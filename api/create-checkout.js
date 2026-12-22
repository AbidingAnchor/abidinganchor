import { handleCreateCheckout } from '../server/createCheckout.js'
import { createClient } from '@supabase/supabase-js'
import Stripe from 'stripe'

export default async function handler(req, res) {
  const secret = process.env.STRIPE_SECRET_KEY
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  if (!secret || !url || !key) {
    res.status(503).json({ error: 'Checkout is not available until the server price is configured.' })
    return
  }
  try {
    const result = await handleCreateCheckout({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
      stripe: new Stripe(secret),
      supabase: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'Checkout could not be started.' })
  }
}
