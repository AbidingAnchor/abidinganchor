// Applies every .sql file in a folder, in filename order, against DATABASE_URL.
// Each file is sent as one multi-statement query, which Postgres's simple
// query protocol runs as a single implicit transaction (same effect as
// `psql -1`) -- so a failure partway through one file rolls back just that
// file, cleanly, and stops before touching the next one.
//
// Usage: node _apply-migrations.cjs "<folder of .sql files>"

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

async function main() {
  const folder = process.argv[2]
  if (!folder || !fs.existsSync(folder)) {
    console.error('Usage: node _apply-migrations.cjs "<folder of .sql files>"')
    process.exit(1)
  }
  const connectionString = process.env.DATABASE_URL
  const isLocal = /localhost|127\.0\.0\.1/.test(connectionString)
  const client = new Client({ connectionString, ssl: isLocal ? false : { rejectUnauthorized: false } })
  await client.connect()

  const files = fs.readdirSync(folder).filter((f) => f.endsWith('.sql')).sort()
  console.log(`Applying ${files.length} files, in order, one transaction each:\n`)

  for (const file of files) {
    const sql = fs.readFileSync(path.join(folder, file), 'utf8')
    try {
      await client.query(sql)
      console.log(`  OK   ${file}`)
    } catch (err) {
      console.error(`  FAIL ${file} -- ${err.message}`)
      console.error('\nStopped. This file was rolled back automatically. No later files were applied.')
      await client.end()
      process.exit(1)
    }
  }

  await client.end()
  console.log('\nAll files applied successfully.')
}

main().catch((err) => {
  console.error('Apply failed:', err.message)
  process.exit(1)
})
