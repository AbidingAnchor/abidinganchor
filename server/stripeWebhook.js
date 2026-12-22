import {
  allowlistFromEnv,
  cancellationDecision,
  checkoutBinding,
  checkoutIdentity,
  invoiceAccountId,
  isActiveMonthlySubscription,
  renewalDecision,
  subscriptionPriceIds,
  tierForPrices,
} from './billing.js'

export function rawBodyError(rawBody) {
  if (typeof rawBody === 'string' || Buffer.isBuffer(rawBody)) return ''
  return 'Webhook requires the raw request body.'
}

async function claimEvent(supabase, event) {
  const { error } = await supabase.from('stripe_webhook_events').insert({
    id: event.id,
    event_type: event.type,
  })
  if (!error) return 'claimed'
  if (error.code === '23505') return 'duplicate'
  return 'unavailable'
}

async function releaseClaim(supabase, eventId) {
  await supabase.from('stripe_webhook_events').delete().eq('id', eventId)
}

async function queueReconciliation(supabase, event, fields) {
  const { error } = await supabase.from('stripe_reconciliation').insert({
    event_id: event.id,
    event_type: event.type,
    user_id: fields.userId || null,
    customer_email: fields.email || null,
    price_id: fields.priceId || null,
    reason: fields.reason,
    status: 'pending',
    event_created: event.created || null,
  })
  if (error) throw error
}

async function latestApplication(supabase, key) {
  const { data, error } = await supabase
    .from('stripe_entitlement_applications')
    .select('last_event_created, user_id')
    .eq('subscription_key', key)
    .maybeSingle()
  if (error) throw error
  return data
}

async function stampApplication(supabase, key, event, userId, tier) {
  const { error } = await supabase.from('stripe_entitlement_applications').upsert({
    subscription_key: key,
    user_id: userId,
    last_event_created: event.created || 0,
    last_event_id: event.id,
    tier,
  }, { onConflict: 'subscription_key' })
  if (error) throw error
}

function isStale(existing, event) {
  if (!existing) return false
  return Number(existing.last_event_created) > Number(event.created || 0)
}

async function loadProfile(supabase, userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, supporter_tier, is_founding_member, is_supporter, name_color, profile_border, is_admin, companion_daily_limit, legacy_cosmetics')
    .eq('id', userId)
    .maybeSingle()
  if (error) throw error
  return data
}

async function applyProfilePatch(supabase, userId, patch) {
  const { error } = await supabase.from('profiles').update(patch).eq('id', userId)
  if (error) throw error
}

async function remainingActiveMonthly(stripe, subscription, allowlist) {
  const customerId = typeof subscription?.customer === 'string'
    ? subscription.customer
    : subscription?.customer?.id || ''
  if (!customerId || !stripe.subscriptions?.list) return null
  const listed = await stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 })
  return (listed.data || []).filter((item) => (
    item.id !== subscription.id && isActiveMonthlySubscription(item, allowlist)
  )).length
}

async function lineItems(stripe, session) {
  if (session?.line_items?.data?.length) return session
  if (!session?.id || !stripe?.checkout?.sessions?.listLineItems) return session
  const listed = await stripe.checkout.sessions.listLineItems(session.id, { limit: 10 })
  return { ...session, line_items: listed }
}

export async function handleStripeWebhook({ method, rawBody, signature, env, stripe, supabase }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const bodyProblem = rawBodyError(rawBody)
  if (bodyProblem) return { status: 400, body: { error: bodyProblem } }
  if (!env?.STRIPE_WEBHOOK_SECRET || !signature) {
    return { status: 400, body: { error: 'Webhook signature verification failed' } }
  }

  let event
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, env.STRIPE_WEBHOOK_SECRET)
  } catch {
    return { status: 400, body: { error: 'Webhook signature verification failed' } }
  }

  const claim = await claimEvent(supabase, event)
  if (claim === 'duplicate') return { status: 200, body: { received: true, duplicate: true } }
  if (claim === 'unavailable') return { status: 503, body: { error: 'Webhook storage is not ready.' } }

  try {
    const allowlist = allowlistFromEnv(env)
    if (event.type === 'checkout.session.completed') {
      const session = await lineItems(stripe, event.data.object)
      const { data: intent, error: intentError } = await supabase
        .from('stripe_checkout_intents')
        .select('session_id, user_id, price_id')
        .eq('session_id', session.id)
        .maybeSingle()
      if (intentError) throw intentError
      const preview = checkoutBinding({ session, intent, allowlist })
      if (preview.action !== 'grant') {
        await queueReconciliation(supabase, event, {
          userId: preview.userId,
          email: session.customer_details?.email || session.customer_email || '',
          priceId: preview.priceIds?.[0] || '',
          reason: preview.reason,
        })
        if (preview.userId) await supabase.from('monthly_checkout_claims').delete().eq('user_id', preview.userId)
        return { status: 200, body: { received: true, reconciliation: preview.reason } }
      }
      const key = session.subscription || session.id
      const existing = await latestApplication(supabase, key)
      if (isStale(existing, event)) {
        await supabase.from('monthly_checkout_claims').delete().eq('user_id', preview.userId)
        return { status: 200, body: { received: true, skipped: 'stale-event' } }
      }
      const profile = await loadProfile(supabase, preview.userId)
      if (!profile) throw new Error('missing profile')
      if (profile.supporter_tier === 'lifetime' && preview.tier !== 'lifetime') {
        await supabase.from('monthly_checkout_claims').delete().eq('user_id', preview.userId)
        return { status: 200, body: { received: true, skipped: 'preserve-lifetime' } }
      }
      const decision = checkoutBinding({ session, intent, allowlist, profile })
      await applyProfilePatch(supabase, decision.userId, decision.patch)
      await stampApplication(supabase, key, event, decision.userId, decision.tier)
      await supabase.from('monthly_checkout_claims').delete().eq('user_id', decision.userId)
      return { status: 200, body: { received: true } }
    }

    if (event.type === 'checkout.session.expired') {
      const session = event.data.object
      const userId = session?.metadata?.supabase_user_id || session?.client_reference_id || ''
      if (userId) await supabase.from('monthly_checkout_claims').delete().eq('user_id', userId)
      return { status: 200, body: { received: true, expired: true } }
    }

    if (event.type === 'invoice.paid') {
      const invoice = event.data.object
      const subscriptionId = typeof invoice.subscription === 'string'
        ? invoice.subscription
        : invoice.subscription?.id || invoice.parent?.subscription_details?.subscription || ''
      let subscription = invoice.subscription && typeof invoice.subscription === 'object'
        ? invoice.subscription
        : null
      if (!subscription && subscriptionId && stripe.subscriptions?.retrieve) {
        try {
          subscription = await stripe.subscriptions.retrieve(subscriptionId)
        } catch (error) {
          const missing = error?.statusCode === 404 || error?.code === 'resource_missing'
          if (!missing) throw error
          subscription = { id: subscriptionId, status: 'canceled', metadata: {} }
        }
      }
      const prior = subscriptionId ? await latestApplication(supabase, subscriptionId) : null
      const boundUserId = invoiceAccountId(invoice, subscription) || prior?.user_id || ''
      const decision = renewalDecision({
        invoice,
        subscription,
        profile: boundUserId ? await loadProfile(supabase, boundUserId) : null,
        allowlist,
        boundUserId,
      })
      if (decision.action === 'reconcile') {
        await queueReconciliation(supabase, event, {
          userId: decision.userId,
          email: invoice.customer_email || '',
          priceId: decision.priceIds?.[0] || '',
          reason: decision.reason,
        })
        return { status: 200, body: { received: true, reconciliation: decision.reason } }
      }
      if (decision.action !== 'confirm' && decision.action !== 'grant') {
        return { status: 200, body: { received: true, skipped: decision.reason } }
      }
      const key = subscriptionId || invoice.id
      if (isStale(prior, event)) {
        return { status: 200, body: { received: true, skipped: 'stale-event' } }
      }
      await applyProfilePatch(supabase, decision.userId, decision.patch)
      await stampApplication(supabase, key, event, decision.userId, decision.tier)
      return { status: 200, body: { received: true, renewal: decision.action } }
    }

    if (event.type === 'customer.subscription.deleted') {
      const subscription = event.data.object
      const userId = checkoutIdentity({
        client_reference_id: subscription?.metadata?.supabase_user_id,
        metadata: { supabase_user_id: subscription?.metadata?.supabase_user_id },
      })
      const priceId = subscriptionPriceIds(subscription)[0] || ''
      if (!userId) {
        let email = subscription?.customer_email || ''
        if (!email && subscription?.customer && stripe.customers?.retrieve) {
          const customer = await stripe.customers.retrieve(subscription.customer)
          email = customer?.email || ''
        }
        await queueReconciliation(supabase, event, { email, priceId, reason: 'email-only' })
        return { status: 200, body: { received: true, reconciliation: 'email-only' } }
      }
      const priceTier = tierForPrices(subscriptionPriceIds(subscription), allowlist)
      const profile = await loadProfile(supabase, userId)
      const remaining = await remainingActiveMonthly(stripe, subscription, allowlist)
      const decision = cancellationDecision(profile, priceTier, { remainingActiveMonthly: remaining })
      if (decision.action !== 'downgrade-monthly') {
        return { status: 200, body: { received: true, skipped: decision.reason } }
      }
      const key = subscription.id
      const existing = await latestApplication(supabase, key)
      if (isStale(existing, event)) {
        return { status: 200, body: { received: true, skipped: 'stale-event' } }
      }
      await applyProfilePatch(supabase, userId, decision.patch)
      await stampApplication(supabase, key, event, userId, 'free')
      return { status: 200, body: { received: true } }
    }

    return { status: 200, body: { received: true, skipped: 'unhandled-event' } }
  } catch {
    await releaseClaim(supabase, event.id).catch(() => {})
    return { status: 500, body: { error: 'Failed to record the billing event.' } }
  }
}
