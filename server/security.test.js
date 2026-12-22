import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { costUsdFromMicro, metricRowFromProvider } from './aiCost.js'
import { compareAndSwapReserve } from './aiUsage.js'
import { DAILY_LIMITS, recordAuthorizedUsage } from './aiCompanion.js'
import {
  cancellationDecision,
  checkoutBinding,
  productionStoreEnv,
  revenueCatState,
  storeEntitlementDecision,
  storeGrantDecision,
  tierFromRevenueCatSubscriber,
} from './billing.js'
import { scripturePath } from './scriptureProxy.js'
import { discordWebhook } from './notify.js'
import { STRIPE_MONTHLY_LINK, STRIPE_LIFETIME_LINK } from '../src/utils/stripeCheckout.js'
import { profileBootstrapDecision } from '../src/lib/profileBootstrap.js'

const root = new URL('../', import.meta.url)

function read(path) {
  return readFileSync(new URL(path, root), 'utf8')
}

test('request metrics record tokens and cost without conversation content', () => {
  const row = metricRowFromProvider({
    usage: { input_tokens: 1200, output_tokens: 400 },
    content: [{ text: 'A verse the metrics table must not store.' }],
  }, { userId: '11111111-1111-4111-8111-111111111111', messageCount: 3 })
  assert.deepEqual(
    Object.keys(row).sort(),
    ['cost_micro_usd', 'input_tokens', 'message_count', 'model', 'output_tokens', 'user_id'],
  )
  assert.equal(row.cost_micro_usd, 3200)
  assert.equal(costUsdFromMicro(row.cost_micro_usd), 0.0032)
  assert.equal(JSON.stringify(row).includes('verse'), false)
  const metricsSql = read('supabase/migrations/20261217160000_ai_request_metrics.sql')
  assert.match(metricsSql, /revoke insert, update, delete/)
  assert.doesNotMatch(metricsSql, /prompt|reply|summary|content/)
})

test('new daily limits stay 5, 20, and 20', () => {
  assert.deepEqual(DAILY_LIMITS, { free: 5, monthly: 20, lifetime: 20 })
})

test('simultaneous reserves cannot pass the limit', async () => {
  let count = 4
  let readers = 0
  let release
  const bothStarted = new Promise((resolve) => {
    release = resolve
  })
  const store = {
    async read() {
      readers += 1
      const snapshot = count
      if (readers === 2) release()
      else await bothStarted
      return { count: snapshot }
    },
    async insertIfAbsent() {
      return { ok: false }
    },
    async updateIfCount(_userId, _date, expected, next) {
      if (count !== expected) return { ok: false }
      count = next
      return { ok: true }
    },
  }
  const [first, second] = await Promise.all([
    compareAndSwapReserve(store, { userId: 'u', usageDate: '2026-12-17', limit: 5 }),
    compareAndSwapReserve(store, { userId: 'u', usageDate: '2026-12-17', limit: 5 }),
  ])
  const allowed = [first, second].filter((result) => result.allowed)
  assert.equal(allowed.length, 1)
  assert.equal(count, 5)
  assert.equal(first.count + second.count > 5, true)
})

test('twenty parallel reserves stop at five', async () => {
  let count = 0
  let chain = Promise.resolve()
  const exclusive = (fn) => {
    const run = chain.then(fn, fn)
    chain = run.then(() => {}, () => {})
    return run
  }
  const store = {
    read() {
      return exclusive(async () => ({ count }))
    },
    insertIfAbsent() {
      return exclusive(async () => {
        if (count !== 0) return { ok: false }
        count = 1
        return { ok: true }
      })
    },
    updateIfCount(_userId, _date, expected, next) {
      return exclusive(async () => {
        if (count !== expected) return { ok: false }
        count = next
        return { ok: true }
      })
    },
  }
  const results = await Promise.all(Array.from({ length: 20 }, () => (
    compareAndSwapReserve(store, { userId: 'u', usageDate: '2026-12-17', limit: 5 })
  )))
  assert.equal(results.filter((result) => result.allowed).length, 5)
  assert.equal(count, 5)
})

test('price ids grant access and amounts do not', () => {
  const allowlist = {
    monthly: ['price_monthly'],
    lifetime: ['price_lifetime'],
    legacyMonthly: ['price_legacy_monthly'],
  }
  const userId = '11111111-1111-4111-8111-111111111111'
  const session = {
    id: 'cs_1',
    amount_total: 900,
    client_reference_id: userId,
    metadata: { supabase_user_id: userId, price_id: 'price_legacy_monthly' },
    line_items: { data: [{ price: { id: 'price_legacy_monthly' } }] },
  }
  const granted = checkoutBinding({
    session,
    intent: { session_id: 'cs_1', user_id: userId, price_id: 'price_legacy_monthly' },
    allowlist,
  })
  assert.equal(granted.tier, 'monthly')
  const amountOnly = checkoutBinding({
    session: { ...session, line_items: { data: [] }, metadata: { supabase_user_id: userId } },
    intent: { session_id: 'cs_1', user_id: userId, price_id: 'price_monthly' },
    allowlist,
  })
  assert.equal(amountOnly.action, 'reconcile')
  assert.equal(checkoutBinding({
    session: { ...session, client_reference_id: '22222222-2222-4222-8222-222222222222' },
    intent: { session_id: 'cs_1', user_id: userId, price_id: 'price_legacy_monthly' },
    allowlist,
  }).reason, 'unbound-checkout')
})

test('cancellation keeps lifetime access, colors, and founding fields', () => {
  const lifetime = cancellationDecision({
    supporter_tier: 'lifetime',
    is_founding_member: true,
    name_color: '#fff',
    profile_border: 'gold',
  }, 'monthly')
  assert.equal(lifetime.reason, 'preserve-lifetime')
  const founderMonthly = cancellationDecision({
    supporter_tier: 'monthly',
    is_founding_member: true,
    name_color: '#fff',
    profile_border: 'gold',
  }, 'monthly', { remainingActiveMonthly: 0 })
  assert.deepEqual(founderMonthly.patch, { supporter_tier: 'free', is_supporter: false })
  assert.equal(cancellationDecision({
    supporter_tier: 'monthly',
  }, 'monthly', { remainingActiveMonthly: 1 }).reason, 'another-subscription-active')
  assert.equal(Object.hasOwn(founderMonthly.patch, 'name_color'), false)
  assert.equal(Object.hasOwn(founderMonthly.patch, 'is_founding_member'), false)
  assert.equal(cancellationDecision({ supporter_tier: 'monthly' }, '').reason, 'unverified-price')
})

test('store purchase, restore, cancellation, and expiration keep lifetime and badges', () => {
  const now = Date.parse('2026-12-17T00:00:00Z')
  const active = revenueCatState({
    entitlements: {
      monthly: {
        product_identifier: 'supporter_monthly',
        expires_date: '2027-01-01T00:00:00Z',
        unsubscribe_detected_at: '2026-12-01T00:00:00Z',
      },
    },
  }, now)
  assert.equal(active.tier, 'monthly')
  assert.equal(active.monthlyExpired, false)
  const expired = revenueCatState({
    entitlements: {
      monthly: { product_identifier: 'supporter_monthly', expires_date: '2026-12-01T00:00:00Z' },
    },
  }, now)
  assert.equal(expired.tier, '')
  assert.equal(expired.monthlyExpired, true)
  const decision = storeGrantDecision({ supporter_tier: 'monthly', is_founding_member: true, name_color: '#fff' }, '')
  assert.equal(decision.reason, 'no-store-entitlement')
  assert.equal(storeGrantDecision({ supporter_tier: 'lifetime' }, 'monthly').reason, 'preserve-lifetime')
  const expiredDecision = storeEntitlementDecision({
    supporter_tier: 'monthly',
    is_founding_member: true,
    name_color: '#fff',
    profile_border: 'gold',
  }, expired)
  assert.equal(expiredDecision.action, 'expire-monthly')
  assert.deepEqual(expiredDecision.patch, { supporter_tier: 'free', is_supporter: false })
  assert.equal(storeEntitlementDecision({ supporter_tier: 'lifetime', name_color: '#fff' }, expired).reason, 'no-store-entitlement')
})

test('AbidingAnchor Pro distinguishes Play monthly and lifetime without changing founder grants', () => {
  const now = Date.parse('2026-12-19T00:00:00Z')
  const monthly = revenueCatState({
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'supporter_monthly',
        product_plan_identifier: 'monthly-499',
        expires_date: '2027-01-01T00:00:00Z',
      },
    },
  }, now)
  const monthlyCombined = revenueCatState({
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'supporter_monthly:monthly-499',
        expires_date: '2027-01-01T00:00:00Z',
      },
    },
  }, now)
  const lifetime = revenueCatState({
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'lifetime_4999',
        expires_date: null,
      },
    },
    subscriptions: {
      supporter_monthly: { expires_date: '2027-01-01T00:00:00Z', product_plan_identifier: 'monthly-499' },
    },
  }, now)
  const expired = revenueCatState({
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'supporter_monthly',
        product_plan_identifier: 'monthly-499',
        expires_date: '2026-12-01T00:00:00Z',
      },
    },
  }, now)
  assert.equal(monthly.tier, 'monthly')
  assert.equal(monthlyCombined.tier, 'monthly')
  assert.equal(lifetime.tier, 'lifetime')
  assert.equal(expired.monthlyExpired, true)
  assert.equal(storeEntitlementDecision({ supporter_tier: 'lifetime', is_founding_member: true }, monthly).reason, 'preserve-lifetime')
  assert.equal(storeEntitlementDecision({ supporter_tier: 'free', is_founding_member: true }, lifetime).patch.supporter_tier, 'lifetime')
  assert.equal(Object.hasOwn(storeEntitlementDecision({ supporter_tier: 'free', is_founding_member: true }, lifetime).patch, 'is_founding_member'), false)
})

test('sandbox store purchases grant on staging and never on production', () => {
  const now = Date.parse('2026-12-19T00:00:00Z')
  const sandboxMonthly = {
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'supporter_monthly',
        product_plan_identifier: 'monthly-499',
        expires_date: '2027-01-01T00:00:00Z',
      },
    },
    subscriptions: {
      supporter_monthly: {
        expires_date: '2027-01-01T00:00:00Z',
        product_plan_identifier: 'monthly-499',
        is_sandbox: true,
      },
    },
  }
  const productionMonthly = {
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'supporter_monthly',
        product_plan_identifier: 'monthly-499',
        expires_date: '2027-01-01T00:00:00Z',
      },
    },
    subscriptions: {
      supporter_monthly: {
        expires_date: '2027-01-01T00:00:00Z',
        product_plan_identifier: 'monthly-499',
        is_sandbox: false,
      },
    },
  }
  const sandboxLifetime = {
    entitlements: {
      'AbidingAnchor Pro': {
        product_identifier: 'lifetime_4999',
        expires_date: null,
      },
    },
    non_subscriptions: {
      lifetime_4999: [{ is_sandbox: true, purchase_date: '2026-12-01T00:00:00Z' }],
    },
  }
  assert.equal(revenueCatState(sandboxMonthly, now).tier, 'monthly')
  assert.equal(revenueCatState(sandboxMonthly, now, { ignoreSandbox: true }).tier, '')
  assert.equal(revenueCatState(productionMonthly, now, { ignoreSandbox: true }).tier, 'monthly')
  assert.equal(revenueCatState(sandboxLifetime, now).tier, 'lifetime')
  assert.equal(revenueCatState(sandboxLifetime, now, { ignoreSandbox: true }).tier, '')
  assert.equal(productionStoreEnv({ SUPABASE_URL: 'https://afxnrmejeynwnqimokve.supabase.co' }), false)
  assert.equal(productionStoreEnv({ SUPABASE_URL: 'https://trjnpqwcvfgiwypjzbjn.supabase.co' }), true)
  assert.equal(productionStoreEnv({
    SUPABASE_URL: 'https://afxnrmejeynwnqimokve.supabase.co',
    VERCEL_ENV: 'production',
  }), false)
  assert.equal(storeEntitlementDecision({
    supporter_tier: 'lifetime',
    is_founding_member: true,
  }, revenueCatState(sandboxMonthly, now, { ignoreSandbox: true })).reason, 'no-store-entitlement')
  assert.equal(storeEntitlementDecision({
    supporter_tier: 'free',
    is_founding_member: true,
  }, revenueCatState(sandboxLifetime, now, { ignoreSandbox: true })).reason, 'no-store-entitlement')
})

test('scripture proxy and discord notices reject unsafe targets', () => {
  assert.equal(scripturePath('/bibles/abc/chapters/GEN.1'), '/bibles/abc/chapters/GEN.1')
  assert.equal(scripturePath('https://evil.example'), '')
  assert.equal(scripturePath('/bibles/../secret'), '')
  assert.equal(discordWebhook({ DISCORD_FEEDBACK_WEBHOOK_URL: 'https://discord.com/api/webhooks/1/token' }, 'feedback').includes('discord.com'), true)
  assert.equal(discordWebhook({ DISCORD_FEEDBACK_WEBHOOK_URL: 'https://evil.example/api/webhooks/1/token' }, 'feedback'), '')
})

test('published payment links stay recorded and are not opened by the app', () => {
  assert.equal(STRIPE_MONTHLY_LINK, 'https://buy.stripe.com/cNifZibWh3FF2I35PfdAk01')
  assert.equal(STRIPE_LIFETIME_LINK, 'https://buy.stripe.com/9B6bJ2gcx2BB3M76TjdAk02')
  assert.doesNotMatch(read('src/pages/Support.jsx') + read('src/pages/SupporterUpgrade.jsx'), /buy\.stripe\.com/)
  assert.doesNotMatch(read('src/pages/Fellowship.jsx'), /fellowship_members'\)\s*\.insert/)
  assert.match(read('supabase/migrations/20261217150000_fellowship_lock_and_bound_checkout.sql'), /revoke insert on public\.fellowship_members/)
})

test('a hidden profile is not recreated or reset', () => {
  assert.equal(profileBootstrapDecision({
    rpcRow: { id: '11111111-1111-4111-8111-111111111111', onboarding_completed: true },
    rpcMissing: false,
    selectRow: null,
    selectDenied: true,
  }).action, 'existing')
  assert.equal(profileBootstrapDecision({
    rpcRow: null,
    rpcMissing: true,
    selectRow: { id: '11111111-1111-4111-8111-111111111111' },
    selectDenied: false,
  }).action, 'existing')
  assert.equal(profileBootstrapDecision({
    rpcRow: null,
    rpcMissing: false,
    selectRow: null,
    selectDenied: true,
  }).action, 'leave-unchanged')
  assert.equal(profileBootstrapDecision({
    rpcRow: null,
    rpcMissing: true,
    selectRow: null,
    selectDenied: false,
  }).action, 'create')
  assert.equal(profileBootstrapDecision({
    rpcRow: null,
    rpcMissing: false,
    selectRow: null,
    selectDenied: false,
    requestFailed: true,
  }).action, 'leave-unchanged')
})

test('privacy and stability SQL keep own-row access and admin-only reports', () => {
  const privacy = read('supabase/migrations/20261217120000_ai_companion_privacy.sql')
  const stability = read('supabase/migrations/20261217140000_security_stability.sql')
  assert.match(privacy, /auth\.uid\(\) = user_id/)
  assert.match(stability, /where public\.ai_usage\.count < p_limit/)
  assert.match(stability, /alter table public\.reports enable row level security/)
  assert.match(stability, /is_account_admin/)
  assert.match(stability, /auth\.uid\(\) = reported_by|reports_select_own/)
  assert.match(stability, /join_fellowship_with_invite/)
  assert.match(stability, /stripe_webhook_events/)
  assert.match(stability, /new\.is_founding_member := old\.is_founding_member/)
  assert.match(stability, /new\.onboarding_completed := old\.onboarding_completed/)
  assert.match(stability, /new\.reading_streak := old\.reading_streak/)
  assert.doesNotMatch(stability, /supporter_tier = 'monthly'/)
})

test('client source no longer reads confidential provider secrets', () => {
  const app = read('src/App.jsx')
  const joined = [
    'src/pages/Settings.jsx',
    'src/pages/PrayerWall.jsx',
    'src/pages/BibleVideos.jsx',
    'src/pages/AudioBible.jsx',
    'src/services/apiBible.js',
    'src/components/BibleReader.jsx',
  ].map(read).join('\n')
  assert.doesNotMatch(joined, /VITE_DISCORD|VITE_YOUTUBE_API_KEY|VITE_API_BIBLE_KEY|VITE_ELEVENLABS_API_KEY/)
  assert.match(read('src/pages/JoinFellowship.jsx'), /join_fellowship_with_invite/)
  assert.doesNotMatch(read('src/pages/JoinFellowship.jsx'), /fellowship_invites/)
  assert.doesNotMatch(read('src/pages/JoinFellowship.jsx'), /fellowship_members'\)\s*\.insert/)
  assert.match(read('src/pages/EditProfile.jsx'), /readOwnProfile\(user\.id\)/)
  assert.doesNotMatch(read('src/pages/EditProfile.jsx'), /\.update\([\s\S]{0,240}\)\s*\.select\(\)/)
  assert.doesNotMatch(read('src/lib/dailyAppStreak.js'), /select\('id, reading_streak, last_active_date'\)/)
  assert.match(app, /path="\/join\/:invite_code" element=\{<JoinFellowship/)
  for (const path of ['/ai-companion', '/testimony-wall', '/settings', '/support', '/edit-profile']) {
    const route = app.slice(app.indexOf(`path="${path}"`), app.indexOf(`path="${path}"`) + 180)
    assert.doesNotMatch(route, /guestOk/)
  }
})

test('profile privacy keeps public labels and hides private columns', () => {
  const privacy = read('supabase/migrations/20261217170000_profile_column_privacy.sql')
  const rollback = read('supabase/rollback/20261217_preserve_billing_and_metrics.sql')
  for (const column of ['display_name', 'username', 'avatar_url', 'supporter_tier', 'name_color', 'profile_border', 'bio']) {
    assert.match(privacy, new RegExp(`\\b${column}\\b`))
  }
  assert.match(privacy, /revoke select on table public\.profiles from anon, authenticated/)
  assert.match(privacy, /to_jsonb\(p\) - 'push_token'/)
  assert.doesNotMatch(privacy, /grant select \(\s*email/i)
  assert.doesNotMatch(privacy, /last_chapter/)
  assert.doesNotMatch(privacy, /lower\(p\.email\)/)
  assert.match(privacy, /to authenticated;/)
  assert.match(read('src/pages/Fellowship.jsx'), /display_name, username, avatar_url/)
  assert.doesNotMatch(read('src/pages/Friends.jsx'), /select\('id, full_name, email'\)/)
  assert.doesNotMatch(read('src/pages/Friends.jsx'), /\.eq\('email'/)
  assert.match(rollback, /keeping public\.% because it has rows/)
  assert.match(rollback, /ai_request_metrics/)
  assert.match(rollback, /stripe_checkout_intents/)
})

test('authorized server usage log stores only the account id', async () => {
  const rows = []
  const admin = {
    from(table) {
      return {
        insert(row) {
          rows.push({ table, row })
          return Promise.resolve({ error: null })
        },
      }
    },
  }
  await recordAuthorizedUsage(admin, '11111111-1111-4111-8111-111111111111')
  assert.equal(rows.length, 1)
  assert.equal(rows[0].table, 'ai_logs')
  assert.deepEqual(Object.keys(rows[0].row), ['user_id'])
})
