const { Client } = require('pg')

// Pre-migration counts (from the real production backup / restore).
const preMigration = {
  ai_usage: 14, app_updates: 1, community_prayers: 2, fellowship_invites: 4,
  fellowship_members: 4, fellowship_posts: 1, fellowships: 4,
  journal_activity_log: 12, journal_entries: 9, personal_prayers: 6,
  prayer_wall: 5, profiles: 46, reports: 2, testimonies: 1,
  testimony_reactions: 5, verse_highlights: 7, verse_notes: 2,
}

async function main() {
  const connectionString = process.env.DATABASE_URL
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString)
  const client = new Client({ connectionString, ssl: isLocal ? false : { rejectUnauthorized: false } })
  await client.connect()

  console.log('--- 1. No data loss: every pre-migration table still has its rows ---')
  let allMatch = true
  for (const [table, expectedCount] of Object.entries(preMigration)) {
    const res = await client.query(`select count(*)::int as n from public."${table}"`)
    const actual = res.rows[0].n
    const ok = actual === expectedCount
    if (!ok) allMatch = false
    console.log(`  ${table}: ${actual} (expected ${expectedCount}) ${ok ? 'OK' : '*** MISMATCH ***'}`)
  }

  console.log('\n--- 2. Journal entries specifically: zero loss, content intact ---')
  const journal = await client.query(`select count(*)::int as n, count(content)::int as with_content from public.journal_entries`)
  console.log(`  journal_entries: ${journal.rows[0].n} rows, ${journal.rows[0].with_content} with non-null content`)

  console.log('\n--- 3. Subscriber / founder entitlements unchanged ---')
  const tiers = await client.query(`
    select
      coalesce(supporter_tier, '(none)') as supporter_tier,
      is_supporter,
      is_founding_member,
      count(*)::int as n
    from public.profiles
    group by 1, 2, 3
    order by 1, 2, 3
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
  console.log(`  profile_moderation rows: ${modCount.rows[0].n} (expect 46, one per profile)`)
  const banned = await client.query(`select count(*)::int as n from public.profile_moderation where is_banned = true`)
  console.log(`  profile_moderation.is_banned = true: ${banned.rows[0].n}`)

  console.log('\n--- 5. profiles.select(*) equivalent still works (no broken column refs) ---')
  const star = await client.query(`select * from public.profiles limit 1`)
  console.log(`  select * on profiles: OK, ${star.fields.length} columns returned`)

  console.log('\n--- 6. RLS still enabled on every table that had it before ---')
  const rls = await client.query(`
    select count(*)::int as n from pg_tables t
    join pg_class c on c.relname = t.tablename
    where t.schemaname = 'public' and c.relrowsecurity = false
  `)
  console.log(`  public tables with RLS disabled: ${rls.rows[0].n} (investigate if > 0, except brand-new tables not meant to have RLS)`)

  console.log('\n--- 7. companion_daily_limit sanity (from release_blockers.sql) ---')
  const limit = await client.query(`
    select count(*) filter (where companion_daily_limit is null)::int as nulls,
           count(*) filter (where companion_daily_limit <= 0)::int as non_positive,
           count(*)::int as total
    from public.profiles
  `)
  console.log(`  companion_daily_limit: ${limit.rows[0].nulls} null, ${limit.rows[0].non_positive} <= 0, out of ${limit.rows[0].total} profiles`)

  await client.end()
  console.log(allMatch ? '\nAll pre-migration row counts preserved.' : '\nSome row counts changed -- investigate before proceeding.')
}

main().catch((err) => {
  console.error('Verify failed:', err.message)
  process.exit(1)
})
