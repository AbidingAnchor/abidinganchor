import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'
import { parseEnv } from 'node:util'
import { loadEnv } from 'vite'
import {
  ANDROID_PRODUCTION_API_ORIGIN,
  ANDROID_PRODUCTION_APP_ORIGIN,
  verifyAndroidProductionConfig,
} from '../src/utils/androidProductionConfig.js'

const root = fileURLToPath(new URL('../', import.meta.url))
const productionRecord = join(root, '.vercel/.env.production.local')
const deployment = parseEnv(await readFile(productionRecord, 'utf8'))
if (deployment.APP_ORIGIN !== ANDROID_PRODUCTION_APP_ORIGIN) {
  throw new Error('The linked production deployment does not name the expected application origin.')
}
for (const name of Object.keys(process.env)) {
  if (name.startsWith('VITE_')) delete process.env[name]
}
process.env.VITE_APP_ENV = 'production'
process.env.VITE_NATIVE_API_BASE = ANDROID_PRODUCTION_API_ORIGIN
process.env.VITE_SUPABASE_URL = deployment.VITE_SUPABASE_URL
process.env.VITE_SUPABASE_ANON_KEY = deployment.VITE_SUPABASE_ANON_KEY
if (deployment.VITE_SCRIPTURE_API) process.env.VITE_SCRIPTURE_API = deployment.VITE_SCRIPTURE_API

verifyAndroidProductionConfig(loadEnv('android-production', root))
console.log('Android production client configuration verified against the local deployment record.')
if (!process.argv.includes('--prepare')) process.exit(0)

const response = await fetch(new URL('/api/heart', ANDROID_PRODUCTION_API_ORIGIN), {
  headers: { Accept: 'application/json' },
  redirect: 'error',
  signal: AbortSignal.timeout(15_000),
})
if (!response.ok || !response.headers.get('content-type')?.includes('application/json') || !Array.isArray((await response.json()).topics)) {
  throw new Error('Production /api/heart did not return the JSON required by Android. Web asset preparation is blocked.')
}

function runNode(relativePath, args) {
  const result = spawnSync(process.execPath, [join(root, relativePath), ...args], { cwd: root, stdio: 'inherit' })
  if (result.status !== 0) {
    throw new Error('Android production web asset preparation failed.')
  }
}

runNode('node_modules/vite/bin/vite.js', ['build', '--mode', 'android-production', '--emptyOutDir'])

const dist = join(root, 'dist')
const files = {}
for (const entry of await readdir(dist, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue
  const path = join(entry.parentPath, entry.name)
  const relative = path.slice(dist.length + 1).replaceAll('\\', '/')
  files[relative] = createHash('sha256').update(await readFile(path)).digest('hex')
}
await writeFile(join(dist, 'android-production-build.json'), JSON.stringify({
  environment: process.env.VITE_APP_ENV,
  supabaseOrigin: process.env.VITE_SUPABASE_URL,
  apiOrigin: process.env.VITE_NATIVE_API_BASE,
  files,
}))
runNode('node_modules/@capacitor/cli/bin/capacitor', ['sync', 'android'])
