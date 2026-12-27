// Compares the aggregate baseline_metrics.json captured by _backup-before-migration.cjs
// against the current state of the restored+migrated local database.
// No PII is read here -- just the same aggregate counts the backup already recorded.

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

async function main() {
  const backupDir = process.argv[2]
  if (!backupDir || !fs.existsSync(backupDir)) {
    console.error('Usage: node _compare-baseline.cjs "<path to a pre-migration-* backup folder>"')
    process.exit(1)
  }
  const baselinePath = path.join(backupDir, 'baseline_metrics.json')
  if (!fs.existsSync(baselinePath)) {
    console.error('No baseline_metrics.json found in that backup folder.')
    process.exit(1)
  }
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
  console.log('Baseline captured at backup time:')
  console.log(JSON.stringify(baseline, null, 2))

  const connectionString = process.env.DATABASE_URL
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString)
  const client = new Client({ connectionString, ssl: isLocal ? false : { rejectUnauthorized: false } })
  await client.connect()

  console.log('\nCurrent state of the restored+migrated database:')
  const journal = await client.query(`select count(*)::int as n from public.journal_entries`)
  const fellowships = await client.query(`select count(*)::int as n from public.fellowships`)
  const reports = await client.query(`select count(*)::int as n from public.reports`)
  const testimonies = await client.query(`select count(*)::int as n from public.testimonies`)
  const profiles = await client.query(`select count(*)::int as n from public.profiles`)
  const now = {
    journal_entries: journal.rows[0].n,
    fellowships: fellowships.rows[0].n,
    reports: reports.rows[0].n,
    testimonies: testimonies.rows[0].n,
    profiles: profiles.rows[0].n,
  }
  console.log(JSON.stringify(now, null, 2))

  await client.end()
}

main().catch((err) => {
  console.error('Compare failed:', err.message)
  process.exit(1)
})
