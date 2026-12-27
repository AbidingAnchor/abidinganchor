// Read-only safety gate, run BEFORE touching production.
// 1. Refuses to continue unless DATABASE_URL points at the real production
//    project ref (never prints the connection string itself).
// 2. Captures a live snapshot of row counts right now (not the hours-old
//    backup numbers) -- this is the real "before" baseline for the
//    no-data-loss check after migrating.
// 3. Inspects supabase_migrations.schema_migrations so the migration files
//    can be reconciled against it correctly (columns + already-applied
//    versions), without guessing at its structure.

const { Client } = require('pg')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'

const tables = [
  'ai_usage', 'app_updates', 'community_prayers', 'fellowship_invites',
  'fellowship_members', 'fellowship_posts', 'fellowships',
  'journal_activity_log', 'journal_entries', 'personal_prayers',
  'prayer_wall', 'profiles', 'reports', 'testimonies',
  'testimony_reactions', 'verse_highlights', 'verse_notes',
]

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in this terminal session.')
    process.exit(1)
  }
  if (!connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`REFUSING: DATABASE_URL does not reference the expected production project (${EXPECTED_PROJECT_REF}).`)
    console.error('This script will not run against anything else. Check DATABASE_URL and retry.')
    process.exit(1)
  }
  console.log(`Project ref confirmed: ${EXPECTED_PROJECT_REF} matches DATABASE_URL.\n`)

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()

  console.log('--- Live pre-migration row counts (right now, not the backup timestamp) ---')
  const snapshot = {}
  for (const table of tables) {
    const res = await client.query(`select count(*)::int as n from public."${table}"`)
    snapshot[table] = res.rows[0].n
    console.log(`  ${table}: ${res.rows[0].n}`)
  }

  console.log('\n--- supabase_migrations.schema_migrations structure ---')
  const cols = await client.query(`
    select column_name, data_type from information_schema.columns
    where table_schema = 'supabase_migrations' and table_name = 'schema_migrations'
    order by ordinal_position
  `)
  for (const row of cols.rows) {
    console.log(`  ${row.column_name}: ${row.data_type}`)
  }

  console.log('\n--- Currently applied migration versions (most recent 20) ---')
  const applied = await client.query(`
    select version, name from supabase_migrations.schema_migrations
    order by version desc limit 20
  `)
  for (const row of applied.rows) {
    console.log(`  ${row.version}  ${row.name || ''}`)
  }

  await client.end()

  const fs = require('fs')
  fs.writeFileSync('_production-pre-migration-snapshot.json', JSON.stringify(snapshot, null, 2))
  console.log('\nSnapshot saved to _production-pre-migration-snapshot.json for the post-migration comparison.')
  console.log('\nSafe to proceed to the next step.')
}

main().catch((err) => {
  console.error('Pre-check failed:', err.message)
  process.exit(1)
})
