import test from 'node:test'
import assert from 'node:assert/strict'
import { handleCreateCheckout } from './createCheckout.js'
import { handleStripeWebhook } from './stripeWebhook.js'

function memorySupabase(seed = {}) {
  const tables = {
    profiles: (seed.profiles || []).map((row) => ({ ...row })),
    stripe_webhook_events: [],
    stripe_checkout_intents: (seed.intents || []).map((row) => ({ ...row })),
    stripe_reconciliation: [],
    stripe_entitlement_applications: [],
    monthly_checkout_claims: [],
  }
  let failUpdates = 0
  const run = (table, method, payload, filters) => {
    const rows = tables[table]
    if (!rows) return { data: null, error: { code: '42P01' } }
    const matches = () => rows.filter((row) => filters.every((filter) => row[filter.column] === filter.value))
    if (method === 'insert') {
      if (table === 'stripe_webhook_events' && rows.some((row) => row.id === payload.id)) {
        return { data: null, error: { code: '23505' } }
      }
      if (table === 'monthly_checkout_claims' && rows.some((row) => row.user_id === payload.user_id)) {
        return { data: null, error: { code: '23505' } }
      }
      rows.push({ ...payload })
      return { data: payload, error: null }
    }
    if (method === 'delete') {
      matches().forEach((row) => rows.splice(rows.indexOf(row), 1))
      return { data: null, error: null }
    }
    if (method === 'update') {
      if (failUpdates > 0) {
        failUpdates -= 1
        return { data: null, error: { message: 'write failed' } }
      }
      matches().forEach((row) => Object.assign(row, payload))
      return { data: matches(), error: null }
    }
    if (method === 'upsert') {
      const key = 'subscription_key'
      const index = rows.findIndex((row) => row[key] === payload[key])
      if (index >= 0) rows[index] = { ...rows[index], ...payload }
      else rows.push({ ...payload })
      return { data: payload, error: null }
    }
    return { data: matches(), error: null }
  }
  const builder = (table, method, payload, filters = []) => ({
    eq(column, value) {
      return builder(table, method, payload, [...filters, { column, value }])
    },
    maybeSingle() {
      const outcome = run(table, method, payload, filters)
      return Promise.resolve({ data: outcome.data?.[0] || null, error: outcome.error || null })
    },
    then(resolve, reject) {
      return Promise.resolve(run(table, method, payload, filters)).then(resolve, reject)
    },
  })
  return {
    tables,
    failNextUpdates(count) { failUpdates = count },
    from(table) {
      return {
        insert: (row) => builder(table, 'insert', row),
        select: () => builder(table, 'select'),
        update: (patch) => builder(table, 'update', patch),
        delete: () => builder(table, 'delete'),
        upsert: (row) => builder(table, 'upsert', row),
      }
    },
  }
}

const stripe = {
  webhooks: {
    constructEvent(body, signature, secret) {
      if (signature !== 'signed' || secret !== 'whsec') throw new Error('bad signature')
      return JSON.parse(body)
    },
  },
  customers: { async retrieve() { return { email: 'member@example.com' } } },
  subscriptions: { async list() { return { data: [] } } },
}

const env = {
  STRIPE_WEBHOOK_SECRET: 'whsec',
  STRIPE_PRICE_MONTHLY: 'price_monthly',
  STRIPE_PRICE_LIFETIME: 'price_lifetime',
  STRIPE_PRICE_LEGACY_MONTHLY: 'price_legacy_monthly',
  APP_ORIGIN: 'https://abidinganchor.com',
}

const userId = '11111111-1111-4111-8111-111111111111'

function checkoutEvent(id = 'evt_checkout') {
  return {
    id,
    type: 'checkout.session.completed',
    created: 200,
    data: {
      object: {
        id: 'cs_1',
        amount_total: 499,
        subscription: 'sub_1',
        client_reference_id: userId,
        customer_details: { email: 'someone-else@example.com' },
        metadata: { supabase_user_id: userId, price_id: 'price_legacy_monthly' },
        line_items: { data: [{ price: { id: 'price_legacy_monthly' } }] },
      },
    },
  }
}

function profile(tier = 'free') {
  return {
    id: userId,
    supporter_tier: tier,
    is_founding_member: true,
    name_color: '#fff',
    profile_border: 'gold',
    is_admin: false,
    is_supporter: tier !== 'free',
  }
}

test('verified legacy price grants monthly without using the email or the amount', async () => {
  const db = memorySupabase({
    profiles: [profile()],
    intents: [{ session_id: 'cs_1', user_id: userId, price_id: 'price_legacy_monthly' }],
  })
  assert.equal((await handleStripeWebhook({
    method: 'POST', rawBody: { parsed: true }, signature: 'signed', env, stripe, supabase: db,
  })).status, 400)
  db.failNextUpdates(1)
  const failed = await handleStripeWebhook({
    method: 'POST', rawBody: JSON.stringify({ ...checkoutEvent('evt_fail'), data: { object: { ...checkoutEvent().data.object, id: 'cs_1' } } }), signature: 'signed', env, stripe, supabase: db,
  })
  assert.equal(failed.status, 500)
  assert.equal(db.tables.profiles[0].supporter_tier, 'free')
  assert.equal(db.tables.stripe_webhook_events.length, 0)

  const ok = await handleStripeWebhook({
    method: 'POST', rawBody: JSON.stringify(checkoutEvent()), signature: 'signed', env, stripe, supabase: db,
  })
  assert.equal(ok.status, 200)
  assert.equal(db.tables.profiles[0].supporter_tier, 'monthly')
  assert.equal(db.tables.profiles[0].companion_daily_limit, 20)
  assert.equal(db.tables.profiles[0].name_color, '#fff')
  assert.equal(db.tables.profiles[0].profile_border, 'gold')
  assert.equal(db.tables.profiles[0].is_founding_member, true)
  const duplicate = await handleStripeWebhook({
    method: 'POST', rawBody: JSON.stringify(checkoutEvent()), signature: 'signed', env, stripe, supabase: db,
  })
  assert.equal(duplicate.body.duplicate, true)
  const race = await Promise.all([1, 2].map(() => handleStripeWebhook({
    method: 'POST', rawBody: JSON.stringify(checkoutEvent('evt_race')), signature: 'signed', env, stripe, supabase: db,
  })))
  assert.equal(race.filter((result) => result.body.duplicate).length, 1)
})

test('email-only and stale events do not change a preserved account', async () => {
  const db = memorySupabase({ profiles: [profile('monthly')] })
  const queued = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify({
      id: 'evt_email',
      type: 'customer.subscription.deleted',
      created: 50,
      data: { object: { id: 'sub_email', customer: 'cus_1', metadata: {} } },
    }),
    signature: 'signed',
    env,
    stripe,
    supabase: db,
  })
  assert.equal(queued.body.reconciliation, 'email-only')
  assert.equal(db.tables.profiles[0].supporter_tier, 'monthly')

  const lifetime = memorySupabase({ profiles: [profile('lifetime')] })
  const kept = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify({
      id: 'evt_life',
      type: 'customer.subscription.deleted',
      created: 300,
      data: { object: { id: 'sub_life', customer: 'cus_life', metadata: { supabase_user_id: userId, price_id: 'price_monthly' } } },
    }),
    signature: 'signed',
    env,
    stripe,
    supabase: lifetime,
  })
  assert.equal(kept.body.skipped, 'preserve-lifetime')
  assert.equal(lifetime.tables.profiles[0].supporter_tier, 'lifetime')

  const ordered = memorySupabase({
    profiles: [profile('monthly')],
    intents: [{ session_id: 'cs_1', user_id: userId, price_id: 'price_legacy_monthly' }],
  })
  await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify({
      id: 'evt_delete_new',
      type: 'customer.subscription.deleted',
      created: 300,
      data: { object: { id: 'sub_1', customer: 'cus_ordered', metadata: { supabase_user_id: userId, price_id: 'price_legacy_monthly' } } },
    }),
    signature: 'signed',
    env,
    stripe,
    supabase: ordered,
  })
  const stale = await handleStripeWebhook({
    method: 'POST', rawBody: JSON.stringify(checkoutEvent('evt_old')), signature: 'signed', env, stripe, supabase: ordered,
  })
  assert.equal(stale.body.skipped, 'stale-event')
  assert.equal(ordered.tables.profiles[0].supporter_tier, 'free')
  assert.equal(ordered.tables.profiles[0].is_founding_member, true)
  assert.equal(ordered.tables.profiles[0].profile_border, 'gold')
})

test('server checkout ignores a user id supplied by the browser', async () => {
  const seen = {}
  const db = memorySupabase()
  const result = await handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'lifetime', userId: '22222222-2222-4222-8222-222222222222' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: {
      checkout: {
        sessions: {
          async create(payload) {
            seen.payload = payload
            return { id: 'cs_new', url: 'https://checkout.stripe.com/c/pay/cs_test' }
          },
        },
      },
    },
    supabase: db,
  })
  assert.equal(result.status, 200)
  assert.equal(seen.payload.client_reference_id, userId)
  assert.equal(seen.payload.metadata.supabase_user_id, userId)
  assert.equal(seen.payload.line_items[0].price, 'price_lifetime')
  assert.equal(db.tables.stripe_checkout_intents[0].user_id, userId)
  assert.equal(db.tables.stripe_checkout_intents[0].price_id, 'price_lifetime')
})

function renewalInvoice(overrides = {}) {
  return {
    id: 'evt_renew',
    type: 'invoice.paid',
    created: 400,
    data: {
      object: {
        id: 'in_1',
        billing_reason: 'subscription_cycle',
        amount_paid: 900,
        customer_email: 'legacy@example.com',
        subscription: 'sub_legacy',
        lines: { data: [{ price: { id: 'price_legacy_monthly' } }] },
        parent: { subscription_details: { metadata: { supabase_user_id: userId } } },
        ...overrides,
      },
    },
  }
}

test('invoice.paid confirms a bound legacy renewal and preserves lifetime access', async () => {
  const stripeWithSubscription = {
    ...stripe,
    subscriptions: { async retrieve(id) { return { id, status: 'active', metadata: { supabase_user_id: userId } } } },
  }
  const legacy = memorySupabase({ profiles: [profile('monthly')] })
  const confirmed = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify(renewalInvoice()),
    signature: 'signed',
    env,
    stripe: stripeWithSubscription,
    supabase: legacy,
  })
  assert.equal(confirmed.body.renewal, 'confirm')
  assert.equal(legacy.tables.profiles[0].supporter_tier, 'monthly')
  assert.equal(legacy.tables.profiles[0].is_founding_member, true)
  assert.equal(legacy.tables.profiles[0].name_color, '#fff')
  assert.equal(legacy.tables.profiles[0].profile_border, 'gold')
  assert.equal(legacy.tables.stripe_reconciliation.length, 0)

  const unbound = memorySupabase({ profiles: [profile('monthly')] })
  const queued = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify(renewalInvoice({
      parent: { subscription_details: { metadata: {} } },
      amount_paid: 900,
      lines: { data: [{ price: { id: 'price_legacy_monthly' }, amount: 900 }] },
    })),
    signature: 'signed',
    env,
    stripe: { ...stripe, subscriptions: { async retrieve(id) { return { id, status: 'active', metadata: {} } } } },
    supabase: unbound,
  })
  assert.equal(queued.body.reconciliation, 'unbound-renewal')
  assert.equal(unbound.tables.profiles[0].supporter_tier, 'monthly')

  const unknownPrice = memorySupabase({ profiles: [profile('monthly')] })
  const rejected = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify(renewalInvoice({
      lines: { data: [{ price: { id: 'price_other' }, amount: 900 }] },
    })),
    signature: 'signed',
    env,
    stripe: stripeWithSubscription,
    supabase: unknownPrice,
  })
  assert.equal(rejected.body.reconciliation, 'unverified-price')
  assert.equal(unknownPrice.tables.profiles[0].supporter_tier, 'monthly')

  const lifetime = memorySupabase({ profiles: [profile('lifetime')] })
  const kept = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify(renewalInvoice({ id: 'in_life' })),
    signature: 'signed',
    env,
    stripe: stripeWithSubscription,
    supabase: lifetime,
  })
  assert.equal(kept.body.skipped, 'preserve-lifetime')
  assert.equal(lifetime.tables.profiles[0].supporter_tier, 'lifetime')
  assert.equal(lifetime.tables.profiles[0].is_founding_member, true)

  const canceled = memorySupabase({ profiles: [profile('free')] })
  const ignored = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify(renewalInvoice({ id: 'in_cancel' })),
    signature: 'signed',
    env,
    stripe: { ...stripe, subscriptions: { async retrieve(id) { return { id, status: 'canceled', metadata: { supabase_user_id: userId } } } } },
    supabase: canceled,
  })
  assert.equal(ignored.body.skipped, 'subscription-not-active')
  assert.equal(canceled.tables.profiles[0].supporter_tier, 'free')
})

test('a second monthly checkout is refused and one cancellation keeps the other subscription', async () => {
  const created = []
  const duplicateStripe = {
    ...stripe,
    customers: {
      async list() {
        return { data: [{ id: 'cus_dup' }] }
      },
    },
    subscriptions: {
      async list() {
        return {
          data: [
            { id: 'sub_a', status: 'active', items: { data: [{ price: { id: 'price_monthly' } }] } },
            { id: 'sub_b', status: 'active', items: { data: [{ price: { id: 'price_monthly' } }] } },
          ],
        }
      },
    },
    checkout: {
      sessions: {
        async create(payload) {
          created.push(payload)
          return { id: 'cs_should_not', url: 'https://checkout.stripe.com/c/pay/cs_should_not' }
        },
      },
    },
  }
  const blocked = await handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'monthly' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: duplicateStripe,
    supabase: memorySupabase({ profiles: [profile('monthly')] }),
  })
  assert.equal(blocked.status, 409)
  assert.equal(created.length, 0)

  const lifetimeCheckout = await handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'lifetime' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: duplicateStripe,
    supabase: memorySupabase({ profiles: [profile('monthly')] }),
  })
  assert.equal(lifetimeCheckout.status, 200)
  assert.equal(created.length, 1)
  assert.equal(created[0].mode, 'payment')

  const db = memorySupabase({ profiles: [profile('monthly')] })
  const kept = await handleStripeWebhook({
    method: 'POST',
    rawBody: JSON.stringify({
      id: 'evt_one_of_two',
      type: 'customer.subscription.deleted',
      created: 500,
      data: {
        object: {
          id: 'sub_a',
          customer: 'cus_dup',
          metadata: { supabase_user_id: userId },
          items: { data: [{ price: { id: 'price_monthly' } }] },
        },
      },
    }),
    signature: 'signed',
    env,
    stripe: duplicateStripe,
    supabase: db,
  })
  assert.equal(kept.body.skipped, 'another-subscription-active')
  assert.equal(db.tables.profiles[0].supporter_tier, 'monthly')
  assert.equal(db.tables.profiles[0].is_supporter, true)
  assert.equal(db.tables.profiles[0].is_founding_member, true)
  assert.equal(db.tables.profiles[0].name_color, '#fff')
  assert.equal(db.tables.profiles[0].profile_border, 'gold')
})

test('simultaneous monthly checkouts cannot create a second session', async () => {
  let created = 0
  const stripeRace = {
    ...stripe,
    customers: { async list() { return { data: [] } } },
    subscriptions: {
      async list() { return { data: [] } },
      async search() { return { data: [] } },
    },
    checkout: {
      sessions: {
        async create() {
          created += 1
          await new Promise((resolve) => setTimeout(resolve, 30))
          return { id: `cs_race_${created}`, url: 'https://checkout.stripe.com/c/pay/test', status: 'open', expires_at: Math.floor(Date.now() / 1000) + 3600 }
        },
        async retrieve(id) {
          return { id, url: 'https://checkout.stripe.com/c/pay/test', status: 'open' }
        },
      },
    },
  }
  const db = memorySupabase()
  const results = await Promise.all(Array.from({ length: 8 }, () => handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'monthly' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: stripeRace,
    supabase: db,
  })))
  assert.equal(created, 1)
  assert.equal(results.every((result) => result.status === 200 || result.status === 409), true)
  assert.ok(results.some((result) => result.status === 200))
  assert.equal(db.tables.stripe_checkout_intents.length, 1)
})

test('an unpaid monthly checkout is reused instead of opening a second session', async () => {
  let created = 0
  const stripeReuse = {
    ...stripe,
    customers: { async list() { return { data: [] } } },
    subscriptions: {
      async list() { return { data: [] } },
      async search() { return { data: [] } },
    },
    checkout: {
      sessions: {
        async create() {
          created += 1
          return { id: 'cs_open', url: 'https://checkout.stripe.com/c/pay/open', status: 'open', expires_at: Math.floor(Date.now() / 1000) + 3600 }
        },
        async retrieve(id) {
          return { id, url: 'https://checkout.stripe.com/c/pay/open', status: 'open' }
        },
      },
    },
  }
  const db = memorySupabase()
  const first = await handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'monthly' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: stripeReuse,
    supabase: db,
  })
  const second = await handleCreateCheckout({
    method: 'POST',
    headers: {},
    body: { tier: 'monthly' },
    env,
    authenticate: async () => ({ user: { id: userId, email: 'member@example.com' } }),
    stripe: stripeReuse,
    supabase: db,
  })
  assert.equal(first.status, 200)
  assert.equal(second.status, 200)
  assert.equal(second.body.url, first.body.url)
  assert.equal(created, 1)
})
