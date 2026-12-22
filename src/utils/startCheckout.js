import { postServer } from './serverPost.js'
import { readApiJson } from './apiJson.js'

export async function startServerCheckout(tier) {
  const response = await postServer('/api/create-checkout', { tier })
  const payload = await readApiJson(response).catch(() => null)
  if (!response.ok || !payload?.url) {
    throw new Error(payload?.error || 'Checkout is not available right now.')
  }
  window.open(payload.url, '_blank', 'noopener,noreferrer')
}
