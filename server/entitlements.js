import { productionStoreEnv, revenueCatState, storeEntitlementDecision } from './billing.js'
import { requireUser } from './requireUser.js'

export async function handleSyncEntitlement({ method, headers, body, env = process.env, fetchImpl = fetch }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const auth = await requireUser(headers, env)
  if (auth.error) return auth.error

  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  if (payload.provider !== 'revenuecat') return { status: 400, body: { error: 'Unknown store.' } }

  const secret = env.REVENUECAT_SECRET_API_KEY || ''
  if (!secret) return { status: 503, body: { error: 'Store restoration is not confirmed yet.' } }

  const response = await fetchImpl(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(auth.user.id)}`, {
    headers: { Authorization: `Bearer ${secret}` },
  })
  if (!response.ok) return { status: 502, body: { error: 'The store could not be confirmed.' } }
  const json = await response.json()
  const storeState = revenueCatState(json?.subscriber, Date.now(), {
    ignoreSandbox: productionStoreEnv(env),
  })

  const { data: profile, error: profileError } = await auth.admin
    .from('profiles')
    .select('supporter_tier, is_founding_member, name_color, profile_border, companion_daily_limit, legacy_cosmetics')
    .eq('id', auth.user.id)
    .maybeSingle()
  if (profileError) return { status: 503, body: { error: 'The account could not be confirmed.' } }

  const decision = storeEntitlementDecision(profile, storeState)
  if (decision.action !== 'grant' && decision.action !== 'expire-monthly') {
    return { status: 200, body: { ok: true, skipped: decision.reason } }
  }

  const { error } = await auth.admin.from('profiles').update(decision.patch).eq('id', auth.user.id)
  if (error) return { status: 500, body: { error: 'The account could not be updated.' } }
  return { status: 200, body: { ok: true, tier: decision.patch.supporter_tier } }
}
