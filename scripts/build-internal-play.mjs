import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { resolve } from 'node:path'

const root = resolve(new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1'))
const PRODUCTION_MARKERS = ['trjnpqwcvfgiwypjzbjn', 'abidinganchor.com', 'abidinganchor.netlify.app']
const STAGING_SUPABASE = 'afxnrmejeynwnqimokve'

function loadEnv(file) {
  const env = {}
  if (!existsSync(file)) return env
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (!line || line.startsWith('#')) continue
    const index = line.indexOf('=')
    if (index < 1) continue
    env[line.slice(0, index)] = line.slice(index + 1)
  }
  return env
}

function freeBytes(drive) {
  const result = spawnSync('powershell', [
    '-NoProfile',
    '-Command',
    `(Get-PSDrive -Name ${drive}).Free`,
  ], { encoding: 'utf8' })
  const value = Number(String(result.stdout || '').trim())
  return Number.isFinite(value) ? value : 0
}

function containsMarker(value, markers) {
  const text = String(value || '').toLowerCase()
  return markers.some((marker) => text.includes(marker))
}

const local = loadEnv(resolve(root, '.env.local'))
const development = loadEnv(resolve(root, '.env.development.local'))
const supabaseUrl = String(local.VITE_SUPABASE_URL || '')
const nativeBase = String(process.env.VITE_NATIVE_API_BASE || local.VITE_NATIVE_API_BASE || 'http://10.0.2.2:5180')
const secret = String(development.REVENUECAT_SECRET_API_KEY || '')

if (!supabaseUrl.includes(STAGING_SUPABASE) || containsMarker(supabaseUrl, PRODUCTION_MARKERS)) {
  console.error('Internal Play testing requires the staging Supabase project.')
  process.exit(1)
}
if (containsMarker(nativeBase, PRODUCTION_MARKERS)) {
  console.error('Internal Play testing cannot use the production API.')
  process.exit(1)
}
if (Object.keys(local).some((key) => key.startsWith('VITE_') && secret && local[key] === secret)) {
  console.error('The RevenueCat secret must stay off the client build.')
  process.exit(1)
}
if (secret && Object.entries(local).some(([key, value]) => key.startsWith('VITE_') && String(value).includes(secret))) {
  console.error('The RevenueCat secret must stay off the client build.')
  process.exit(1)
}

const gradle = readFileSync(resolve(root, 'android/app/build.gradle'), 'utf8')
if (!gradle.includes('applicationId "com.abideapp.bible"')) {
  console.error('Internal Play testing requires package com.abideapp.bible.')
  process.exit(1)
}
if (!/internal\s*\{[\s\S]*initWith release/.test(gradle) || /internal\s*\{[\s\S]*applicationIdSuffix/.test(gradle)) {
  console.error('The internal build type must keep package com.abideapp.bible.')
  process.exit(1)
}

const cFree = freeBytes('C')
const dFree = freeBytes('D')
console.log('disk_c_free_gb', (cFree / 1e9).toFixed(2))
console.log('disk_d_free_gb', (dFree / 1e9).toFixed(2))

const env = {
  ...process.env,
  VITE_APP_ENV: 'staging',
  VITE_NATIVE_API_BASE: nativeBase,
  TEMP: process.env.TEMP || 'D:\\AbidingAnchor-build\\tmp',
  TMP: process.env.TMP || 'D:\\AbidingAnchor-build\\tmp',
  GRADLE_USER_HOME: process.env.GRADLE_USER_HOME || 'D:\\AbidingAnchor-build\\gradle',
}

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, env, stdio: 'inherit', shell: true })
  if (result.status !== 0) process.exit(result.status || 1)
}

const keyProperties = resolve(root, 'android/key.properties')
const signingReady = existsSync(keyProperties)

if (process.argv.includes('--check')) {
  console.log('internal_package', 'com.abideapp.bible')
  console.log('internal_app_env', 'staging')
  console.log('internal_supabase', 'staging')
  console.log('internal_api_configured', Boolean(nativeBase))
  console.log('secret_on_client', false)
  console.log('signing_ready', signingReady)
  console.log('rebuild_allowed', cFree >= 2 * 1024 ** 3 && dFree >= 5 * 1024 ** 3)
  process.exit(0)
}

if (cFree < 2 * 1024 ** 3) {
  console.error('C: needs at least 2 GB free before an internal rebuild.')
  process.exit(1)
}
if (dFree < 5 * 1024 ** 3) {
  console.error('D: needs at least 5 GB free for Gradle and Android outputs.')
  process.exit(1)
}

if (!signingReady) {
  console.error('Internal Play testing needs android/key.properties and the existing Play upload key.')
  process.exit(1)
}

run('npm', ['run', 'build'])
run('npx', ['cap', 'sync', 'android'])
run(process.platform === 'win32' ? 'gradlew.bat' : './gradlew', [':app:bundleInternal'], resolve(root, 'android'))

const aab = resolve(root, 'android/app/build/outputs/bundle/internal/app-internal.aab')
if (!existsSync(aab) || statSync(aab).size < 1) {
  console.error('The internal App Bundle was not produced.')
  process.exit(1)
}
console.log('internal_aab_ready', true)
console.log('upload_skipped', true)
