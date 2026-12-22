import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { handleCreateCheckout } from '../server/createCheckout.js'
import { handleManageSubscription } from '../server/accountCenter.js'
import { handleSyncEntitlement } from '../server/entitlements.js'

export default async function handler(req, res) {
  const route = req.query?.route || ''

  if (route === 'create-checkout') {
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
    return
  }

  if (route === 'manage-subscription') {
    try {
      const secret = process.env.STRIPE_SECRET_KEY || ''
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
    return
  }

  if (route === 'sync-entitlement') {
    try {
      const result = await handleSyncEntitlement({
        method: req.method,
        headers: req.headers || {},
        body: req.body,
      })
      res.status(result.status).json(result.body)
    } catch {
      res.status(400).json({ error: 'The store could not be confirmed.' })
    }
    return
  }

  res.status(404).json({ error: 'Unknown billing route.' })
}
