// Cross-checks live Stripe subscription data against the production database's
// supporter/founder entitlement columns. Requires SUPABASE's DATABASE_URL and
// STRIPE_SECRET_KEY to both be set in this terminal -- set by you, never
// shared with or typed into anything I see.
//
// Uses Stripe's REST API directly via https (no extra npm install needed).
// Prints only: email, subscription status, amount, and what the DB says for
// that profile. Never prints the Stripe key or any card/payment details.

const { Client } = require('pg')
const https = require('https')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'

function stripeGet(path, apiKey) {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: 'api.stripe.com',
        path,
        method: 'GET',
        headers: { Authorization: `Bearer ${apiKey}` },
      },
      (res) => {
        let body = ''
        res.on('data', (chunk) => (body += chunk))
        res.on('end', () => {
          try {
            const json = JSON.parse(body)
            if (res.statusCode >= 400) {
              reject(new Error(json.error?.message || `Stripe API error ${res.statusCode}`))
            } else {
              resolve(json)
            }
          } catch (e) {
            reject(e)
          }
        })
      }
    )
    req.on('error', reject)
    req.end()
  })
}

async function main() {
  const connectionString = process.env.DATABASE_URL
  const stripeKey = process.env.STRIPE_SECRET_KEY
  if (!connectionString || !connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`REFUSING: DATABASE_URL does not reference the expected production project (${EXPECTED_PROJECT_REF}).`)
    process.exit(1)
  }
  if (!stripeKey) {
    console.error('STRIPE_SECRET_KEY is not set in this terminal session.')
    process.exit(1)
  }

  console.log('Fetching active Stripe subscriptions...\n')
  const subs = await stripeGet('/v1/subscriptions?status=active&limit=100&expand[]=data.customer', stripeKey)

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()

  console.log(`Found ${subs.data.length} active Stripe subscription(s):\n`)
  for (const sub of subs.data) {
    const email = sub.customer?.email || '(no email on Stripe customer)'
    const amount = sub.items?.data?.[0]?.price?.unit_amount
    const currency = sub.items?.data?.[0]?.price?.currency
    const amountStr = amount != null ? `${(amount / 100).toFixed(2)} ${currency}` : '(unknown amount)'
    const interval = sub.items?.data?.[0]?.price?.recurring?.interval || '?'

    console.log(`  Stripe: ${email} -- ${amountStr}/${interval} -- status: ${sub.status}`)

    const res = await client.query(
      `select supporter_tier, is_supporter, is_founding_member from public.profiles where email = $1`,
      [email]
    )
    if (res.rows.length === 0) {
      console.log(`    *** No matching profile found in the database for this email. ***`)
    } else {
      const p = res.rows[0]
      console.log(`    DB profile: supporter_tier=${p.supporter_tier} is_supporter=${p.is_supporter} founding_member=${p.is_founding_member}`)
      if (!p.is_supporter) {
        console.log(`    *** MISMATCH: active Stripe subscriber but is_supporter is not true in the database. ***`)
      }
    }
    console.log()
  }

  await client.end()
  console.log('Reconciliation complete.')
}

main().catch((err) => {
  console.error('Reconciliation failed:', err.message)
  process.exit(1)
})
