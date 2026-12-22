import Stripe from 'stripe'
import { handleManageSubscription } from '../../server/accountCenter.js'

export async function handler(event) {
  try {
    const secret = process.env.STRIPE_SECRET_KEY || ''
    if (secret.startsWith('sk_live_')) {
      return {
        statusCode: 503,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ error: 'Live billing is not available from this server.' }),
      }
    }
    const stripe = secret ? new Stripe(secret) : null
    const result = await handleManageSubscription({
      method: event.httpMethod,
      headers: event.headers || {},
      body: event.body || '{}',
      env: process.env,
      stripe,
    })
    return {
      statusCode: result.status,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(result.body),
    }
  } catch {
    return {
      statusCode: 400,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ error: 'That request could not be read.' }),
    }
  }
}
