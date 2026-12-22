import { allowlistFromEnv, duplicateMonthlyDecision, isActiveMonthlySubscription } from './billing.js'
import { requireUser } from './requireUser.js'

async function countActiveMonthly(stripe, { userId, email, allowlist }) {
  const found = []
  if (stripe.subscriptions?.search && userId) {
    const searched = await stripe.subscriptions.search({
      query: `metadata['supabase_user_id']:'${userId}'`,
      limit: 100,
    })
    found.push(...(searched.data || []))
  }
  if (email && stripe.customers?.list && stripe.subscriptions?.list) {
    const customers = await stripe.customers.list({ email, limit: 10 })
    for (const customer of customers.data || []) {
      const listed = await stripe.subscriptions.list({
        customer: customer.id,
        status: 'all',
        limit: 100,
      })
      found.push(...(listed.data || []))
    }
  }
  const seen = new Set()
  let count = 0
  for (const subscription of found) {
    if (!subscription?.id || seen.has(subscription.id)) continue
    seen.add(subscription.id)
    if (isActiveMonthlySubscription(subscription, allowlist)) count += 1
  }
  return count
}

async function readClaim(supabase, userId) {
  const { data, error } = await supabase
    .from('monthly_checkout_claims')
    .select('user_id, session_id, expires_at, created_at')
    .eq('user_id', userId)
    .maybeSingle()
  if (error && error.code !== '42P01' && error.code !== 'PGRST205') throw error
  return data || null
}

async function claimMonthlyCheckout(supabase, userId) {
  const { error } = await supabase.from('monthly_checkout_claims').insert({ user_id: userId })
  if (!error) return 'claimed'
  if (error.code === '23505') return 'duplicate'
  if (error.code === '42P01' || error.code === 'PGRST205') return 'unavailable'
  throw error
}

async function releaseMonthlyCheckout(supabase, userId) {
  await supabase.from('monthly_checkout_claims').delete().eq('user_id', userId)
}

async function bindClaimSession(supabase, userId, session) {
  const expires = session?.expires_at
    ? new Date(session.expires_at * 1000).toISOString()
    : new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
  await supabase.from('monthly_checkout_claims').update({
    session_id: session.id,
    expires_at: expires,
  }).eq('user_id', userId)
}

async function reuseOpenSession(stripe, claim) {
  if (!claim?.session_id || !stripe.checkout?.sessions?.retrieve) return null
  try {
    const session = await stripe.checkout.sessions.retrieve(claim.session_id)
    if (session?.status === 'open' && session.url) return session
  } catch {
    return null
  }
  return null
}

function claimExpired(claim) {
  if (!claim) return true
  if (claim.expires_at && new Date(claim.expires_at).getTime() <= Date.now()) return true
  if (!claim.session_id && claim.created_at && Date.now() - new Date(claim.created_at).getTime() > 2 * 60 * 1000) return true
  return false
}

export async function handleCreateCheckout({
  method,
  headers,
  body,
  env = process.env,
  stripe,
  supabase,
  authenticate = requireUser,
}) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const auth = await authenticate(headers, env)
  if (auth.error) return auth.error

  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  const tier = payload.tier === 'lifetime' ? 'lifetime' : payload.tier === 'monthly' ? 'monthly' : ''
  const allowlist = allowlistFromEnv(env)
  const price = tier === 'lifetime' ? allowlist.lifetime[0] : tier === 'monthly' ? allowlist.monthly[0] : ''
  if (!tier || !price || !stripe?.checkout?.sessions?.create || !supabase) {
    return { status: 503, body: { error: 'Checkout is not available until the server price is configured.' } }
  }

  const origin = env.APP_ORIGIN || 'https://abidinganchor.com'
  let heldClaim = false
  try {
    if (tier === 'monthly') {
      const existing = await readClaim(supabase, auth.user.id)
      if (existing) {
        const open = await reuseOpenSession(stripe, existing)
        if (open?.url) return { status: 200, body: { url: open.url, reused: true } }
        if (!claimExpired(existing) && existing.session_id) {
          return {
            status: 409,
            body: { error: 'This account already has an active monthly subscription. A second one was not started.' },
          }
        }
        await releaseMonthlyCheckout(supabase, auth.user.id)
      }
      const claim = await claimMonthlyCheckout(supabase, auth.user.id)
      if (claim === 'duplicate') {
        const raced = await readClaim(supabase, auth.user.id)
        const open = await reuseOpenSession(stripe, raced)
        if (open?.url) return { status: 200, body: { url: open.url, reused: true } }
        return {
          status: 409,
          body: { error: 'This account already has an active monthly subscription. A second one was not started.' },
        }
      }
      heldClaim = claim === 'claimed'
      let activeMonthlyCount = 0
      try {
        activeMonthlyCount = await countActiveMonthly(stripe, {
          userId: auth.user.id,
          email: auth.user.email || '',
          allowlist,
        })
      } catch {
        if (heldClaim) await releaseMonthlyCheckout(supabase, auth.user.id)
        return { status: 503, body: { error: 'Checkout could not confirm the existing subscription.' } }
      }
      if (duplicateMonthlyDecision({ tier, activeMonthlyCount }).action === 'block') {
        if (heldClaim) await releaseMonthlyCheckout(supabase, auth.user.id)
        return {
          status: 409,
          body: { error: 'This account already has an active monthly subscription. A second one was not started.' },
        }
      }
    }
    const session = await stripe.checkout.sessions.create({
      mode: tier === 'lifetime' ? 'payment' : 'subscription',
      line_items: [{ price, quantity: 1 }],
      client_reference_id: auth.user.id,
      customer_email: auth.user.email || undefined,
      metadata: { supabase_user_id: auth.user.id, price_id: price },
      subscription_data: tier === 'monthly'
        ? { metadata: { supabase_user_id: auth.user.id, price_id: price } }
        : undefined,
      success_url: `${origin}/supporter-upgrade?checkout=success`,
      cancel_url: `${origin}/supporter-upgrade?checkout=cancel`,
    })

    const { error } = await supabase.from('stripe_checkout_intents').insert({
      session_id: session.id,
      user_id: auth.user.id,
      price_id: price,
    })
    if (error) {
      if (heldClaim) await releaseMonthlyCheckout(supabase, auth.user.id)
      return { status: 503, body: { error: 'Checkout could not be bound to this account.' } }
    }
    if (heldClaim) await bindClaimSession(supabase, auth.user.id, session)
    if (!session.url) return { status: 502, body: { error: 'Checkout did not return a payment page.' } }
    return { status: 200, body: { url: session.url } }
  } catch (error) {
    if (heldClaim) await releaseMonthlyCheckout(supabase, auth.user.id)
    throw error
  }
}
