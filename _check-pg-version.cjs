const { Client } = require('pg')

async function main() {
  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: { rejectUnauthorized: false } })
  await client.connect()
  const res = await client.query('select version();')
  console.log(res.rows[0].version)
  const extRes = await client.query("select extname, extversion from pg_extension order by extname;")
  console.log('\nExtensions in use:')
  console.log(extRes.rows.map(r => `  ${r.extname} ${r.extversion}`).join('\n'))
  await client.end()
}

main().catch((err) => {
  console.error('Failed:', err.message)
  process.exit(1)
})
