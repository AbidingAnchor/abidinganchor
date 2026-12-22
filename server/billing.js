import { grantedCompanionLimit } from './membership.js'

/** Published amounts are display history only. They never grant access. */
export const PUBLISHED_PRICE_CENTS = {
  monthly: 499,
  lifetime: 4999,
  legacyMonthly: 900,
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const PRESERVE = ['is_founding_member', 'name_color', 'profile_border', 'is_admin', 'companion_daily_limit', 'legacy_cosmetics']

export function allowlistFromEnv(env = {}) {
  const ids = (value) => String(value || '')
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.startsWith('price_'))
  return {
    monthly: ids(env.STRIPE_PRICE_MONTHLY),
    lifetime: ids(env.STRIPE_PRICE_LIFETIME),
    legacyMonthly: ids(env.STRIPE_PRICE_LEGACY_MONTHLY),
  }
}

export function accountReference(session) {
  const raw = session?.client_reference_id || session?.metadata?.supabase_user_id || ''
  const value = String(raw).trim()
  return UUID_RE.test(value) ? value : ''
}

export function checkoutIdentity(session) {
  const reference = accountReference(session)
  const metadataUser = accountReference({ client_reference_id: session?.metadata?.supabase_user_id })
  if (!reference || reference !== metadataUser) return ''
  return reference
}

export function priceIdsFromSession(session) {
  const ids = new Set()
  const items = session?.line_items?.data || []
  for (const item of items) {
    const price = item?.price?.id || (typeof item?.price === 'string' ? item.price : '')
    if (price) ids.add(price)
  }
  const metadataPrice = session?.metadata?.price_id
  if (metadataPrice) ids.add(metadataPrice)
  return [...ids]
}

export function tierForPrices(priceIds, allowlist) {
  const ids = priceIds || []
  if (ids.some((id) => allowlist.lifetime.includes(id))) return 'lifetime'
  if (ids.some((id) => allowlist.monthly.includes(id) || allowlist.legacyMonthly.includes(id))) return 'monthly'
  return ''
}

export function grantPatch(tier, profile = {}) {
  if (tier !== 'monthly' && tier !== 'lifetime') return null
  return {
    supporter_tier: tier,
    is_supporter: true,
    companion_daily_limit: grantedCompanionLimit(tier, profile),
  }
}

export function cancellationDecision(profile, priceTier, context = {}) {
  if (!profile) return { action: 'skip', reason: 'no-profile', preserve: PRESERVE }
  if (profile.supporter_tier === 'lifetime') return { action: 'skip', reason: 'preserve-lifetime', preserve: PRESERVE }
  if (priceTier !== 'monthly') return { action: 'skip', reason: 'unverified-price', preserve: PRESERVE }
  if (profile.supporter_tier !== 'monthly') return { action: 'skip', reason: 'not-monthly', preserve: PRESERVE }
  if (context.remainingActiveMonthly == null) {
    return { action: 'skip', reason: 'subscription-count-unknown', preserve: PRESERVE }
  }
  if (context.remainingActiveMonthly > 0) {
    return { action: 'skip', reason: 'another-subscription-active', preserve: PRESERVE }
  }
  return {
    action: 'downgrade-monthly',
    patch: { supporter_tier: 'free', is_supporter: false },
    preserve: PRESERVE,
  }
}

export const ACTIVE_SUBSCRIPTION = new Set(['active', 'trialing', 'past_due'])

export function subscriptionPriceIds(subscription) {
  const ids = new Set()
  if (subscription?.metadata?.price_id) ids.add(String(subscription.metadata.price_id))
  for (const item of subscription?.items?.data || []) {
    const price = item?.price?.id || (typeof item?.price === 'string' ? item.price : '')
    if (price) ids.add(String(price))
  }
  return [...ids]
}

export function isActiveMonthlySubscription(subscription, allowlist) {
  return ACTIVE_SUBSCRIPTION.has(subscription?.status)
    && tierForPrices(subscriptionPriceIds(subscription), allowlist) === 'monthly'
}

export function duplicateMonthlyDecision({ tier, activeMonthlyCount }) {
  if (tier === 'monthly' && Number(activeMonthlyCount) > 0) {
    return { action: 'block', reason: 'duplicate-monthly' }
  }
  return { action: 'allow' }
}

export function checkoutBinding({ session, intent, allowlist, profile }) {
  const userId = checkoutIdentity(session)
  const priceIds = priceIdsFromSession(session)
  const tier = tierForPrices(priceIds, allowlist)
  if (!tier) return { action: 'reconcile', reason: 'unverified-price', userId, priceIds }
  if (!userId) return { action: 'reconcile', reason: 'unbound-checkout', userId: '', priceIds }
  if (!intent || intent.user_id !== userId || intent.session_id !== session.id || !priceIds.includes(intent.price_id)) {
    return { action: 'reconcile', reason: 'missing-checkout-intent', userId, priceIds }
  }
  if (tierForPrices([intent.price_id], allowlist) !== tier) {
    return { action: 'reconcile', reason: 'price-mismatch', userId, priceIds }
  }
  return { action: 'grant', userId, tier, patch: grantPatch(tier, profile), preserve: PRESERVE, priceIds }
}

function bareStoreProduct(value) {
  return String(value || '').split(':')[0]
}

function isLifetimeStoreProduct(product, key = '') {
  const bare = bareStoreProduct(product)
  return bare === 'lifetime_4999' || key === 'lifetime' || key === 'lifetime_4999'
}

function isMonthlyStoreProduct(product, plan = '', key = '') {
  const bare = bareStoreProduct(product)
  return bare === 'supporter_monthly'
    || product === 'monthly-499'
    || plan === 'monthly-499'
    || key === 'monthly'
    || key === 'supporter_monthly'
    || key === 'supporter_monthly:monthly-499'
}

function storeEntryActive(entry, now) {
  const expiry = entry?.expires_date ? new Date(entry.expires_date).getTime() : null
  return expiry == null || expiry > now
}

const STAGING_SUPABASE_REF = 'afxnrmejeynwnqimokve'
const PRODUCTION_SUPABASE_REF = 'trjnpqwcvfgiwypjzbjn'

export function productionStoreEnv(env = {}) {
  const url = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '')
  if (url.includes(STAGING_SUPABASE_REF)) return false
  if (url.includes(PRODUCTION_SUPABASE_REF)) return true
  return String(env.VERCEL_ENV || '') === 'production'
}

function purchaseEntries(subscriber, product, plan = '') {
  const bare = bareStoreProduct(product)
  const keys = [...new Set([product, bare, plan, plan ? `${bare}:${plan}` : ''].filter(Boolean))]
  const found = []
  for (const key of keys) {
    const subscription = subscriber?.subscriptions?.[key]
    if (subscription && typeof subscription === 'object') found.push(subscription)
    const purchases = subscriber?.non_subscriptions?.[key]
    if (Array.isArray(purchases)) found.push(...purchases.filter((item) => item && typeof item === 'object'))
  }
  return found
}

function relatedPurchaseIsSandbox(subscriber, product, plan = '') {
  const entries = purchaseEntries(subscriber, product, plan)
  if (entries.some((entry) => entry.is_sandbox === false)) return false
  return entries.some((entry) => entry.is_sandbox === true)
}

function entitlementIsSandbox(subscriber, entry) {
  if (entry?.is_sandbox === true) return true
  return relatedPurchaseIsSandbox(
    subscriber,
    String(entry?.product_identifier || ''),
    String(entry?.product_plan_identifier || ''),
  )
}

function lifetimePurchaseAllowed(subscriber, ignoreSandbox) {
  const purchases = []
  for (const [key, list] of Object.entries(subscriber?.non_subscriptions || {})) {
    if (!isLifetimeStoreProduct(key, key) || !Array.isArray(list)) continue
    purchases.push(...list.filter((item) => item && typeof item === 'object'))
  }
  if (purchases.length === 0) return false
  if (!ignoreSandbox) return true
  return purchases.some((purchase) => purchase.is_sandbox !== true)
}

export function revenueCatState(subscriber, now = Date.now(), options = {}) {
  const ignoreSandbox = options.ignoreSandbox === true
  const entitlements = subscriber?.entitlements || {}
  let monthly = false
  let lifetime = false
  let monthlyExpired = false
  for (const [key, entry] of Object.entries(entitlements)) {
    if (!entry || typeof entry !== 'object') continue
    if (ignoreSandbox && entitlementIsSandbox(subscriber, entry)) continue
    const product = String(entry.product_identifier || '')
    const plan = String(entry.product_plan_identifier || '')
    const active = storeEntryActive(entry, now)
    const isLifetime = isLifetimeStoreProduct(product, key)
    const isMonthly = isMonthlyStoreProduct(product, plan, key)
    if (isLifetime && active) lifetime = true
    if (isMonthly && active) monthly = true
    if (isMonthly && !active) monthlyExpired = true
  }

  for (const [key, entry] of Object.entries(subscriber?.subscriptions || {})) {
    if (!entry || typeof entry !== 'object') continue
    if (ignoreSandbox && entry.is_sandbox === true) continue
    const plan = String(entry.product_plan_identifier || '')
    const active = storeEntryActive(entry, now)
    if (isMonthlyStoreProduct(key, plan, key) && active) monthly = true
    if (isMonthlyStoreProduct(key, plan, key) && !active) monthlyExpired = true
  }

  if (lifetimePurchaseAllowed(subscriber, ignoreSandbox)) lifetime = true

  return {
    tier: lifetime ? 'lifetime' : monthly ? 'monthly' : '',
    monthlyExpired: monthlyExpired && !monthly && !lifetime,
  }
}

export function storeEntitlementDecision(profile, state) {
  if (state?.tier === 'lifetime') {
    if (profile?.supporter_tier === 'lifetime') return { action: 'skip', reason: 'already-granted', preserve: PRESERVE }
    return { action: 'grant', patch: grantPatch('lifetime', profile), preserve: PRESERVE }
  }
  if (state?.tier === 'monthly') {
    if (profile?.supporter_tier === 'lifetime') return { action: 'skip', reason: 'preserve-lifetime', preserve: PRESERVE }
    if (profile?.supporter_tier === 'monthly') return { action: 'skip', reason: 'already-granted', preserve: PRESERVE }
    return { action: 'grant', patch: grantPatch('monthly', profile), preserve: PRESERVE }
  }
  if (state?.monthlyExpired && profile?.supporter_tier === 'monthly') {
    return {
      action: 'expire-monthly',
      patch: { supporter_tier: 'free', is_supporter: false },
      preserve: PRESERVE,
    }
  }
  return { action: 'skip', reason: 'no-store-entitlement', preserve: PRESERVE }
}

export function tierFromRevenueCatSubscriber(subscriber, now = Date.now()) {
  return revenueCatState(subscriber, now).tier
}

export function storeGrantDecision(profile, storeTier) {
  return storeEntitlementDecision(profile, { tier: storeTier, monthlyExpired: false })
}

export function invoicePriceIds(invoice) {
  const ids = new Set()
  for (const line of invoice?.lines?.data || []) {
    const price = line?.price?.id
      || (typeof line?.price === 'string' ? line.price : '')
      || line?.pricing?.price_details?.price
      || ''
    if (String(price).startsWith('price_')) ids.add(String(price))
  }
  return [...ids]
}

export function invoiceAccountId(invoice, subscription) {
  const candidates = [
    invoice?.subscription_details?.metadata?.supabase_user_id,
    invoice?.parent?.subscription_details?.metadata?.supabase_user_id,
    invoice?.metadata?.supabase_user_id,
    subscription?.metadata?.supabase_user_id,
  ]
  for (const line of invoice?.lines?.data || []) candidates.push(line?.metadata?.supabase_user_id)
  for (const candidate of candidates) {
    const value = accountReference({ client_reference_id: candidate })
    if (value) return value
  }
  return ''
}

export function renewalDecision({ invoice, subscription, profile, allowlist, boundUserId }) {
  const billingReason = invoice?.billing_reason
  if (billingReason !== 'subscription_cycle' && billingReason !== 'subscription_update') {
    return { action: 'skip', reason: 'not-a-renewal', preserve: PRESERVE }
  }
  const priceIds = invoicePriceIds(invoice)
  const tier = tierForPrices(priceIds, allowlist)
  if (!tier || tier === 'lifetime') {
    return {
      action: 'reconcile',
      reason: tier === 'lifetime' ? 'lifetime-is-not-a-renewal' : 'unverified-price',
      userId: boundUserId || '',
      priceIds,
      preserve: PRESERVE,
    }
  }
  if (!boundUserId) {
    return { action: 'reconcile', reason: 'unbound-renewal', userId: '', priceIds, preserve: PRESERVE }
  }
  if (!profile) {
    return { action: 'reconcile', reason: 'missing-profile', userId: boundUserId, priceIds, preserve: PRESERVE }
  }
  if (profile.supporter_tier === 'lifetime') {
    return { action: 'skip', reason: 'preserve-lifetime', preserve: PRESERVE }
  }
  const status = subscription?.status || ''
  if (status && !ACTIVE_SUBSCRIPTION.has(status)) {
    return { action: 'skip', reason: 'subscription-not-active', preserve: PRESERVE }
  }
  if (profile.supporter_tier !== 'monthly' && !ACTIVE_SUBSCRIPTION.has(status)) {
    return { action: 'skip', reason: 'subscription-not-active', preserve: PRESERVE }
  }
  return {
    action: profile.supporter_tier === 'monthly' ? 'confirm' : 'grant',
    userId: boundUserId,
    tier: 'monthly',
    patch: grantPatch('monthly', profile),
    preserve: PRESERVE,
    priceIds,
  }
}
