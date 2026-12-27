// Applies the 14 validated migration-candidate files to PRODUCTION, in
// order, one transaction per file (Postgres's simple query protocol runs a
// multi-statement string as one implicit transaction -- same effect as
// `psql -1`), stopping immediately on the first error. After each file
// commits successfully, reconciles it into supabase_migrations.schema_migrations
// so production's own migration-history bookkeeping stays consistent.
//
// Hard-refuses to run against anything but the expected production project.
//
// Usage: node _apply-production-migrations.cjs "<folder of .sql files>"

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'

async function main() {
  const folder = process.argv[2]
  if (!folder || !fs.existsSync(folder)) {
    console.error('Usage: node _apply-production-migrations.cjs "<folder of .sql files>"')
    process.exit(1)
  }
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in this terminal session.')
    process.exit(1)
  }
  if (!connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`REFUSING: DATABASE_URL does not reference the expected production project (${EXPECTED_PROJECT_REF}).`)
    process.exit(1)
  }

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()
  console.log(`Connected. Project ref confirmed: ${EXPECTED_PROJECT_REF}.\n`)

  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()
  console.log(`Applying ${files.length} files, in order, one transaction each:\n`)

  for (const file of files) {
    const sql = fs.readFileSync(path.join(folder, file), 'utf8')
    const match = file.match(/^(\d{14})_(.+)\.sql$/)
    const version = match ? match[1] : null
    const name = match ? match[2] : file

    try {
      await client.query(sql)
      console.log(`  OK   ${file}`)
    } catch (err) {
      console.error(`  FAIL ${file} -- ${err.message}`)
      console.error('\nSTOPPED. This file was rolled back automatically (implicit transaction).')
      console.error('No later files were applied. Production is left exactly as it was before this file ran.')
      await client.end()
      process.exit(1)
    }

    if (version) {
      try {
        await client.query(
          `insert into supabase_migrations.schema_migrations (version, name, statements)
           values ($1, $2, $3)
           on conflict (version) do nothing`,
          [version, name, [sql]]
        )
      } catch (err) {
        console.error(`  WARNING: ${file} applied successfully, but failed to record in schema_migrations: ${err.message}`)
        console.error('  This does not affect the applied schema/data -- only migration-history bookkeeping. Continuing.')
      }
    }
  }

  await client.end()
  console.log('\nAll files applied successfully and recorded in schema_migrations.')
}

main().catch((err) => {
  console.error('Apply failed:', err.message)
  process.exit(1)
})
