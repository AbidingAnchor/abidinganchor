const { Client } = require('pg')

const expected = {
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

  let allMatch = true
  for (const [table, expectedCount] of Object.entries(expected)) {
    const res = await client.query(`select count(*)::int as n from public."${table}"`)
    const actual = res.rows[0].n
    const ok = actual === expectedCount
    if (!ok) allMatch = false
    console.log(`  ${table}: ${actual} (expected ${expectedCount}) ${ok ? 'OK' : '*** MISMATCH ***'}`)
  }
  await client.end()
  console.log(allMatch ? '\nAll counts match the backup. Restore is complete.' : '\nSome counts do not match -- investigate before proceeding.')
}

main().catch((err) => {
  console.error('Verify failed:', err.message)
  process.exit(1)
})
