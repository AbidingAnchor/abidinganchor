// Restores table data from a backup folder created by
// _backup-before-migration.cjs, using parameterized queries (not hand-built
// SQL strings) so array/jsonb/null/boolean columns round-trip correctly.
//
// Usage: node _restore-from-backup.cjs "D:\AbidingAnchor-Backups\pre-migration-<timestamp>"
//
// This is only for actually restoring data into an EMPTY, already-created
// schema (e.g. disaster recovery, or testing). It does not create tables --
// run the backed-up schema/structure.json's DDL first if the schema itself
// needs rebuilding too.

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

async function main() {
  const backupDir = process.argv[2]
  if (!backupDir || !fs.existsSync(backupDir)) {
    console.error('Usage: node _restore-from-backup.cjs "<path to a pre-migration-* backup folder>"')
    process.exit(1)
  }
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in this terminal session.')
    process.exit(1)
  }

  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString)
  const client = new Client({ connectionString, ssl: isLocal ? false : { rejectUnauthorized: false } })
  await client.connect()

  const dataDir = path.join(backupDir, 'data')
  const files = fs.readdirSync(dataDir).filter((f) => f.endsWith('.json')).sort()

  if (isLocal) {
    // The local validation sandbox's auth.users is just a minimal stub (no
    // real users in it yet). Pre-populate it with just the IDs that the
    // real data's foreign keys need -- no emails, no other PII, just the
    // UUIDs themselves -- so the restore below can satisfy those FKs.
    // Never done against a real environment (isLocal guards this).
    const ids = new Set()
    for (const file of files) {
      const rows = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'))
      for (const row of rows) {
        if (file === 'profiles.json' && row.id) ids.add(row.id)
        if (row.user_id) ids.add(row.user_id)
      }
    }
    console.log(`Pre-populating auth.users stub with ${ids.size} user id(s) (no other data)...`)
    for (const id of ids) {
      await client.query(
        `insert into auth.users (id) values ($1) on conflict (id) do nothing`,
        [id]
      )
    }
  }

  for (const file of files) {
    const table = file.slice(0, -5)
    const rows = JSON.parse(fs.readFileSync(path.join(dataDir, file), 'utf8'))
    if (rows.length === 0) {
      console.log(`  ${table}: 0 rows, skipping`)
      continue
    }
    const cols = Object.keys(rows[0])
    const colList = cols.map((c) => `"${c}"`).join(', ')
    let restored = 0
    for (const row of rows) {
      const placeholders = cols.map((_, i) => `$${i + 1}`).join(', ')
      const values = cols.map((c) => row[c])
      try {
        await client.query(`insert into public."${table}" (${colList}) values (${placeholders})`, values)
        restored++
      } catch (err) {
        console.error(`  ${table}: failed on one row -- ${err.message}`)
      }
    }
    console.log(`  ${table}: ${restored}/${rows.length} rows restored`)
  }

  await client.end()
  console.log('\nRestore pass complete. Run _verify-after-migration.sql-style count checks to confirm.')
}

main().catch((err) => {
  console.error('Restore failed:', err.message)
  process.exit(1)
})
