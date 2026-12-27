const { Client } = require('pg')
const fs = require('fs')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString || !connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`REFUSING: DATABASE_URL does not reference the expected production project (${EXPECTED_PROJECT_REF}).`)
    process.exit(1)
  }
  if (!fs.existsSync('_production-pre-migration-snapshot.json')) {
    console.error('_production-pre-migration-snapshot.json not found -- run _pre-production-check.cjs first.')
    process.exit(1)
  }
  const preMigration = JSON.parse(fs.readFileSync('_production-pre-migration-snapshot.json', 'utf8'))

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()

  console.log('--- 1. No data loss vs. the live pre-migration snapshot ---')
  let allOk = true
  for (const [table, before] of Object.entries(preMigration)) {
    const res = await client.query(`select count(*)::int as n from public."${table}"`)
    const after = res.rows[0].n
    const ok = after >= before // >= because real users may have added rows since the snapshot
    if (!ok) allOk = false
    console.log(`  ${table}: before=${before} after=${after} ${ok ? 'OK' : '*** ROWS DISAPPEARED ***'}`)
  }

  console.log('\n--- 2. Journal entries: content intact ---')
  const journal = await client.query(`select count(*)::int as n, count(content)::int as with_content from public.journal_entries`)
  console.log(`  journal_entries: ${journal.rows[0].n} rows, ${journal.rows[0].with_content} with non-null content`)

  console.log('\n--- 3. Subscriber / founder entitlements ---')
  const tiers = await client.query(`
    select coalesce(supporter_tier, '(none)') as supporter_tier, is_supporter, is_founding_member, count(*)::int as n
    from public.profiles group by 1, 2, 3 order by 1, 2, 3
  `)
  for (const row of tiers.rows) {
    console.log(`  tier=${row.supporter_tier} is_supporter=${row.is_supporter} founding_member=${row.is_founding_member}: ${row.n}`)
  }

  console.log('\n--- 4. Moderation fields moved off profiles, preserved in profile_moderation ---')
  const profileCols = await client.query(`
    select column_name from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles'
      and column_name in ('role', 'is_banned', 'muted_until', 'banned_at')
  `)
  console.log(`  profiles still has these moderation columns (expect 0): ${profileCols.rows.map(r => r.column_name).join(', ') || '(none)'}`)
  const modCount = await client.query(`select count(*)::int as n from public.profile_moderation`)
  const profCount = await client.query(`select count(*)::int as n from public.profiles`)
  console.log(`  profile_moderation rows: ${modCount.rows[0].n} (profiles: ${profCount.rows[0].n})`)

  console.log('\n--- 5. profiles.select(*) still works ---')
  const star = await client.query(`select * from public.profiles limit 1`)
  console.log(`  select * on profiles: OK, ${star.fields.length} columns returned`)

  console.log('\n--- 6. RLS enabled on every public table ---')
  const rls = await client.query(`
    select count(*)::int as n from pg_tables t
    join pg_class c on c.relname = t.tablename
    where t.schemaname = 'public' and c.relrowsecurity = false
  `)
  console.log(`  public tables with RLS disabled: ${rls.rows[0].n}`)

  console.log('\n--- 7. companion_daily_limit sanity ---')
  const limit = await client.query(`
    select count(*) filter (where companion_daily_limit is null)::int as nulls,
           count(*) filter (where companion_daily_limit <= 0)::int as non_positive,
           count(*)::int as total
    from public.profiles
  `)
  console.log(`  companion_daily_limit: ${limit.rows[0].nulls} null, ${limit.rows[0].non_positive} <= 0, out of ${limit.rows[0].total} profiles`)

  await client.end()
  console.log(allOk ? '\nNo rows disappeared from any table.' : '\n*** INVESTIGATE: some table lost rows. ***')
}

main().catch((err) => {
  console.error('Verify failed:', err.message)
  process.exit(1)
})
