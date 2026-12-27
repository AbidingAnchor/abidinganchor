// Full pre-migration backup: schema DDL, functions, triggers, RLS policies,
// grants, migration history, table data, and aggregate integrity metrics
// (counts only -- no personal data printed to the console).
//
// Writes to D:\AbidingAnchor-Backups\pre-migration-<timestamp>\ (never C:,
// and never inside the git repo -- nothing here should ever be committed).

const { Client } = require('pg')
const fs = require('fs')
const path = require('path')

const EXPECTED_PROJECT_REF = 'trjnpqwcvfgiwypjzbjn'
const BACKUP_ROOT = 'D:\\AbidingAnchor-Backups'

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in this terminal session.')
    process.exit(1)
  }
  if (!connectionString.includes(EXPECTED_PROJECT_REF)) {
    console.error(`SAFETY STOP: DATABASE_URL does not mention project ref ${EXPECTED_PROJECT_REF}.`)
    console.error('This script refuses to run against anything that is not confirmed production.')
    process.exit(1)
  }

  if (!fs.existsSync('D:\\')) {
    console.error('D: drive not found. Refusing to write a backup to C: (limited space). Stopping.')
    process.exit(1)
  }

  const client = new Client({ connectionString, ssl: { rejectUnauthorized: false } })
  await client.connect()

  // Confirm we are actually pointed at the right project, from the server side too.
  const refCheck = await client.query(`select current_database() as db, inet_server_addr()::text as addr`)
  console.log('Connected to:', refCheck.rows[0])

  const stamp = new Date().toISOString().replace(/[:.]/g, '-')
  const outDir = path.join(BACKUP_ROOT, `pre-migration-${stamp}`)
  fs.mkdirSync(outDir, { recursive: true })
  fs.mkdirSync(path.join(outDir, 'data'), { recursive: true })
  fs.mkdirSync(path.join(outDir, 'schema'), { recursive: true })

  // ---- 1. Schema structure: tables, columns, constraints, triggers, grants ----
  const schemaQueries = {
    tables: `select table_name, table_type from information_schema.tables where table_schema='public' order by table_name;`,
    columns: `select table_name, column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema='public' order by table_name, ordinal_position;`,
    constraints: `select tc.table_name, tc.constraint_name, tc.constraint_type, kcu.column_name from information_schema.table_constraints tc left join information_schema.key_column_usage kcu on tc.constraint_name=kcu.constraint_name and tc.table_schema=kcu.table_schema where tc.table_schema='public' order by tc.table_name, tc.constraint_name;`,
    triggers: `select event_object_table, trigger_name, event_manipulation, action_timing, action_statement from information_schema.triggers where trigger_schema='public' order by event_object_table, trigger_name;`,
    grants: `select table_name, grantee, privilege_type from information_schema.role_table_grants where table_schema='public' order by table_name, grantee, privilege_type;`,
    rls_enabled: `select c.relname as table_name, c.relrowsecurity, c.relforcerowsecurity from pg_class c join pg_namespace n on c.relnamespace=n.oid where n.nspname='public' and c.relkind='r' order by c.relname;`,
    policies: `select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check from pg_policies where schemaname='public' order by tablename, policyname;`,
    // full, re-runnable SQL definitions of every function -- the real recovery path if a function needs restoring
    function_definitions: `select p.proname, pg_get_function_identity_arguments(p.oid) as args, pg_get_functiondef(p.oid) as definition from pg_proc p join pg_namespace n on p.pronamespace=n.oid where n.nspname='public' order by p.proname;`,
    migration_history: `select version, name from supabase_migrations.schema_migrations order by version;`,
  }

  const schemaOut = {}
  for (const [key, sql] of Object.entries(schemaQueries)) {
    try {
      const res = await client.query(sql)
      schemaOut[key] = res.rows
      console.log(`  schema/${key}: ${res.rows.length} rows`)
    } catch (err) {
      schemaOut[key] = { error: err.message }
      console.log(`  schema/${key}: FAILED (${err.message})`)
    }
  }
  fs.writeFileSync(path.join(outDir, 'schema', 'structure.json'), JSON.stringify(schemaOut, null, 2))

  // ---- 2. Storage check (files themselves live outside Postgres -- flag if in use) ----
  let storageNote = 'storage schema not found or empty -- no Storage buckets in use'
  try {
    const storageRes = await client.query(`select count(*)::int as object_count from storage.objects`)
    const count = storageRes.rows[0]?.object_count ?? 0
    storageNote = count > 0
      ? `storage.objects has ${count} file(s). THIS BACKUP DOES NOT COVER THOSE FILES -- they live in Supabase's object storage, not Postgres. Back those up separately via the Supabase dashboard (Storage -> download), or they are not covered by this backup at all.`
      : 'storage.objects exists but is empty -- nothing to back up there.'
  } catch {
    // storage schema may not exist at all; that's fine, means no Storage usage
  }
  console.log('\nStorage check:', storageNote)

  // ---- 3. Table data (every public table, full rows) ----
  const tablesRes = await client.query(`select table_name from information_schema.tables where table_schema='public' and table_type='BASE TABLE' order by table_name;`)
  const dataManifest = {}
  for (const { table_name } of tablesRes.rows) {
    const dumpRes = await client.query(`select * from public."${table_name}"`)
    const filePath = path.join(outDir, 'data', `${table_name}.json`)
    fs.writeFileSync(filePath, JSON.stringify(dumpRes.rows, null, 2))
    // integrity self-check: re-count independently and compare to what we just wrote
    const recount = await client.query(`select count(*)::int as n from public."${table_name}"`)
    const writtenBack = JSON.parse(fs.readFileSync(filePath, 'utf8'))
    const ok = writtenBack.length === dumpRes.rowCount && dumpRes.rowCount === recount.rows[0].n
    dataManifest[table_name] = { rowCount: dumpRes.rowCount, verifiedOnDisk: ok }
    console.log(`  data/${table_name}: ${dumpRes.rowCount} rows${ok ? ' (verified on disk)' : ' *** MISMATCH, CHECK THIS ***'}`)
  }

  // ---- 4. Baseline integrity metrics -- counts and aggregates ONLY, no PII ----
  const metrics = {}
  const metricQueries = {
    profiles_total: `select count(*)::int as n from public.profiles`,
    profiles_by_tier: `select supporter_tier, is_founding_member, count(*)::int as n from public.profiles group by supporter_tier, is_founding_member order by 1,2`,
    journal_entries_total: `select count(*)::int as n from public.journal_entries`,
    fellowships_total: `select count(*)::int as n from public.fellowships`,
    fellowship_members_total: `select count(*)::int as n from public.fellowship_members`,
    reports_total: `select count(*)::int as n from public.reports`,
    testimonies_total: `select count(*)::int as n from public.testimonies`,
  }
  for (const [key, sql] of Object.entries(metricQueries)) {
    const res = await client.query(sql)
    metrics[key] = res.rows
  }
  fs.writeFileSync(path.join(outDir, 'baseline_metrics.json'), JSON.stringify(metrics, null, 2))
  console.log('\nBaseline metrics (counts only, no personal data):')
  console.log(JSON.stringify(metrics, null, 2))

  fs.writeFileSync(path.join(outDir, '_manifest.json'), JSON.stringify({
    takenAt: new Date().toISOString(),
    projectRef: EXPECTED_PROJECT_REF,
    dataRowCounts: dataManifest,
    storageNote,
  }, null, 2))

  await client.end()
  console.log(`\nBackup complete: ${outDir}`)
  console.log('This folder is outside the git repo and on D:. Do not add it to git.')
}

main().catch((err) => {
  console.error('Backup failed:', err.message)
  process.exit(1)
})
