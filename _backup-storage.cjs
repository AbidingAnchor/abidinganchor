// Backs up Supabase Storage files (the 49 objects found earlier). These live
// outside Postgres, so this needs the Storage API, not just DATABASE_URL.
//
// Requires two more env vars, set the same way you set DATABASE_URL:
//   SUPABASE_URL                -- e.g. https://trjnpqwcvfgiwypjzbjn.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY   -- from Supabase dashboard -> Project Settings -> API
//     (the "service_role" secret key, not the anon/public key -- needed to read
//     private buckets. Never paste this key into chat with me -- only set it in
//     your own terminal with `set`, same as DATABASE_URL.)
//
// Writes to D:\AbidingAnchor-Backups\storage-pre-migration-<timestamp>\<bucket>\<path>

const { createClient } = require('@supabase/supabase-js')
const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'
const BACKUP_ROOT = 'D:\\AbidingAnchor-Backups'

async function main() {
  const connectionString = process.env.DATABASE_URL
  const supabaseUrl = process.env.SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!connectionString || !connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`SAFETY STOP: DATABASE_URL missing or does not mention project ref ${EXPECTED_PROJECT_REF}.`)
    process.exit(1)
  }
  if (!supabaseUrl || !supabaseUrl.includes(EXPECTED_PROJECT_REF)) {
    console.error(`SAFETY STOP: SUPABASE_URL is not set, or doesn't match project ref ${EXPECTED_PROJECT_REF}.`)
    console.error('Set it with: set SUPABASE_URL=https://trjnpqwcvfgiwypjzbjn.supabase.co')
    process.exit(1)
  }
  if (!serviceKey) {
    console.error('SAFETY STOP: SUPABASE_SERVICE_ROLE_KEY is not set.')
    console.error('Get it from the Supabase dashboard -> Project Settings -> API -> service_role key.')
    console.error('Set it with: set SUPABASE_SERVICE_ROLE_KEY=<the key> (in your terminal, never paste it to me)')
    process.exit(1)
  }
  if (!fs.existsSync('D:\\')) {
    console.error('D: drive not found. Refusing to write to C:. Stopping.')
    process.exit(1)
  }

  // Get the bucket/object list from Postgres metadata first (names/paths only, no file bytes here).
  const pg = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await pg.connect()
  const listRes = await pg.query(`select bucket_id, name, id from storage.objects order by bucket_id, name`)
  await pg.end()
  console.log(`Found ${listRes.rows.length} objects to back up across buckets: ${[...new Set(listRes.rows.map(r => r.bucket_id))].join(', ')}`)

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outDir = path.join(BACKUP_ROOT, `storage-pre-migration-${stamp}`)
  fs.mkdirSync(outDir, { recursive: true })

  const supabase = createClient(supabaseUrl, serviceKey)
  const manifest = []
  let okCount = 0
  let failCount = 0

  for (const row of listRes.rows) {
    const { bucket_id, name } = row
    const { data, error } = await supabase.storage.from(bucket_id).download(name)
    if (error) {
      console.log(`  FAILED: ${bucket_id}/${name} -- ${error.message}`)
      manifest.push({ bucket: bucket_id, path: name, ok: false, error: error.message })
      failCount++
      continue
    }
    const localPath = path.join(outDir, bucket_id, name)
    fs.mkdirSync(path.dirname(localPath), { recursive: true })
    const buf = Buffer.from(await data.arrayBuffer())
    fs.writeFileSync(localPath, buf)
    manifest.push({ bucket: bucket_id, path: name, ok: true, bytes: buf.length })
    okCount++
    console.log(`  ${bucket_id}/${name}: ${buf.length} bytes`)
  }

  fs.writeFileSync(path.join(outDir, '_manifest.json'), JSON.stringify({
    takenAt: new Date().toISOString(),
    totalObjects: listRes.rows.length,
    succeeded: okCount,
    failed: failCount,
    files: manifest,
  }, null, 2))

  console.log(`\nStorage backup complete: ${okCount}/${listRes.rows.length} succeeded, ${failCount} failed.`)
  console.log(`Saved to: ${outDir}`)
  if (failCount > 0) {
    console.log('Some files failed -- check the manifest before considering this backup complete.')
  }
}

main().catch((err) => {
  console.error('Storage backup failed:', err.message)
  process.exit(1)
})
