import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { handleCreateCheckout } from '../../server/createCheckout.js'

export async function handler(event) {
  const secret = process.env.STRIPE_SECRET_KEY
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  if (!secret || !url || !key) {
    return {
      statusCode: 503,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'Checkout is not available until the server price is configured.' }),
    }
  }
  try {
    const result = await handleCreateCheckout({
      method: event.httpMethod,
      headers: event.headers || {},
      body: event.body || '{}',
      stripe: new Stripe(secret),
      supabase: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
    })
    return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(result.body) }
  } catch {
    return { statusCode: 400, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Checkout could not be started.' }) }
  }
}
