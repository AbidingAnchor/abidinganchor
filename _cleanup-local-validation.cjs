// Drops the local validation database that held a restored copy of real
// production data, now that production verification has passed. Connects to
// the 'postgres' maintenance database on the same local server (you can't
// drop a database while connected to it), using the same credentials as your
// local DATABASE_URL.
//
// Usage: set DATABASE_URL to your LOCAL postgres connection string first
// (the localhost one from the restore testing), then:
//   node _cleanup-local-validation.cjs

const { Client } = require('pg')

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString || !/localhost|127\.0\.0\.1/.test(connectionString)) {
    console.error('DATABASE_URL must be set to your LOCAL postgres connection string (localhost), not production.')
    process.exit(1)
  }
  // Swap whatever database name is in the connection string for the
  // 'postgres' maintenance database, so we're not connected to the one
  // we're about to drop.
  const maintenanceUrl = connectionString.replace(/\/[^/?]+(\?|$)/, '/postgres$1')

  const client = new Client({ connectionString: maintenanceUrl, ssl: false })
  await client.connect()

  await client.query(`drop database if exists aa_restore_validation`)
  console.log('Dropped aa_restore_validation. The restored copy of real production data is gone from this machine.')
  console.log('Your original backups on D:\\ are untouched.')

  await client.end()
}

main().catch((err) => {
  console.error('Cleanup failed:', err.message)
  process.exit(1)
})
