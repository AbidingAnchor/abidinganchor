// One-off, read-only schema inspection script.
// Connects directly to Postgres using DATABASE_URL and reads STRUCTURE ONLY:
// table/column/function/policy/constraint/trigger/grant names and types.
// Never reads or writes any row data. Safe to delete after use.

const { Client } = require('pg')
const fs = require('fs')

async function main() {
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) {
    console.error('DATABASE_URL is not set in this terminal session.')
    process.exit(1)
  }

  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  })

  await client.connect()
  console.log('Connected. Reading schema structure (no row data)...')

  const queries = {
    tables: `
      select table_name, table_type
      from information_schema.tables
      where table_schema = 'public'
      order by table_name;
    `,
    columns: `
      select table_name, column_name, data_type, is_nullable, column_default
      from information_schema.columns
      where table_schema = 'public'
      order by table_name, ordinal_position;
    `,
    functions: `
      select p.proname as function_name,
             pg_get_function_identity_arguments(p.oid) as arguments,
             t.typname as return_type
      from pg_proc p
      join pg_namespace n on p.pronamespace = n.oid
      join pg_type t on p.prorettype = t.oid
      where n.nspname = 'public'
      order by p.proname;
    `,
    rls_enabled: `
      select c.relname as table_name, c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
      from pg_class c
      join pg_namespace n on c.relnamespace = n.oid
      where n.nspname = 'public' and c.relkind = 'r'
      order by c.relname;
    `,
    policies: `
      select schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
      from pg_policies
      where schemaname = 'public'
      order by tablename, policyname;
    `,
    constraints: `
      select tc.table_name, tc.constraint_name, tc.constraint_type, kcu.column_name
      from information_schema.table_constraints tc
      left join information_schema.key_column_usage kcu
        on tc.constraint_name = kcu.constraint_name and tc.table_schema = kcu.table_schema
      where tc.table_schema = 'public'
      order by tc.table_name, tc.constraint_name;
    `,
    triggers: `
      select event_object_table, trigger_name, event_manipulation, action_timing, action_statement
      from information_schema.triggers
      where trigger_schema = 'public'
      order by event_object_table, trigger_name;
    `,
    grants: `
      select table_name, grantee, privilege_type
      from information_schema.role_table_grants
      where table_schema = 'public'
      order by table_name, grantee, privilege_type;
    `,
    applied_migrations: `
      select version, name
      from supabase_migrations.schema_migrations
      order by version;
    `,
  }

  const results = {}
  for (const [key, sql] of Object.entries(queries)) {
    try {
      const res = await client.query(sql)
      results[key] = res.rows
      console.log(`  ${key}: ${res.rows.length} rows`)
    } catch (err) {
      results[key] = { error: err.message }
      console.log(`  ${key}: FAILED (${err.message})`)
    }
  }

  await client.end()

  const outPath = 'production_schema_snapshot.json'
  fs.writeFileSync(outPath, JSON.stringify(results, null, 2))
  console.log(`\nDone. Wrote structure-only snapshot to ${outPath}`)
  console.log('(table/column/function/policy/constraint/trigger/grant names and types only — no row data)')
}

main().catch((err) => {
  console.error('Script failed:', err.message)
  process.exit(1)
})
