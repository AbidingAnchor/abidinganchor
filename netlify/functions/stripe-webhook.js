import Stripe from 'stripe'
import { createClient } from '@supabase/supabase-js'
import { handleStripeWebhook } from '../../server/stripeWebhook.js'

export async function handler(event) {
  const secret = process.env.STRIPE_SECRET_KEY
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY
  if (!secret || !url || !key) {
    return { statusCode: 503, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ error: 'Webhook storage is not ready.' }) }
  }
  const result = await handleStripeWebhook({
    method: event.httpMethod,
    rawBody: event.isBase64Encoded ? Buffer.from(event.body || '', 'base64') : (event.body || ''),
    signature: event.headers?.['stripe-signature'] || event.headers?.['Stripe-Signature'],
    env: process.env,
    stripe: new Stripe(secret),
    supabase: createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }),
  })
  return { statusCode: result.status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(result.body) }
}
