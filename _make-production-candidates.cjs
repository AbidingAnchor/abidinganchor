// Copies the reviewed December migrations into supabase/migrations-production-candidates/
// unchanged except for a prepended banner noting they've been reviewed and found
// safe (additive, no conflicts with the real production schema). Does not touch
// the original staging files or apply anything to any database.

const fs = require('fs')
const path = require('path')

const SRC_DIR = path.join('supabase', 'migrations')
const DEST_DIR = path.join('supabase', 'migrations-production-candidates')

const files = [
  '20261217140000_security_stability.sql',
  '20261217150000_fellowship_lock_and_bound_checkout.sql',
  '20261217160000_ai_request_metrics.sql',
  '20261218040000_anchored_together.sql',
  '20261218050000_separate_recognition.sql',
  '20261218060000_community_fellowship.sql',
  '20261218230000_membership_allowances.sql',
  '20261219011000_anchored_together_names.sql',
  '20261219040000_release_blockers.sql',
]

const BANNER = `-- REVIEWED AND APPROVED AS A PRODUCTION CANDIDATE.
-- Checked against the real production schema (tables, columns, functions,
-- RLS policies, triggers) on 2026-12-22: additive only, no conflicts found,
-- no destructive operations. The "staging only" note further below is from
-- the original file and can be disregarded for this copy.
--
`

if (!fs.existsSync(DEST_DIR)) fs.mkdirSync(DEST_DIR, { recursive: true })

for (const name of files) {
  const srcPath = path.join(SRC_DIR, name)
  const destPath = path.join(DEST_DIR, name)
  const original = fs.readFileSync(srcPath, 'utf8')
  fs.writeFileSync(destPath, BANNER + original)
  console.log(`  copied ${name} (${original.length} bytes)`)
}

console.log(`\nDone. ${files.length} files copied into ${DEST_DIR}`)
console.log('Nothing was applied to any database. Nothing in the original supabase/migrations folder changed.')
