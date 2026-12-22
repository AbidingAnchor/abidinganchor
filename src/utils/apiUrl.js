import { Capacitor } from '@capacitor/core'
import { ANDROID_PRODUCTION_API_ORIGIN } from './androidProductionConfig.js'

const PRODUCTION_MARKERS = ['trjnpqwcvfgiwypjzbjn', 'abidinganchor.com', 'abidinganchor.netlify.app']
const STAGING_MARKERS = ['afxnrmejeynwnqimokve', '10.0.2.2', '127.0.0.1', 'localhost', '192.168.1.179']

let resolvedBase = null
let resolving = null

function trimBase(value) {
  return String(value || '').replace(/\/$/, '')
}

function isNative() {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

function appEnv() {
  return String(import.meta.env.VITE_APP_ENV || '').trim().toLowerCase()
}

function configuredNativeBase() {
  return trimBase(import.meta.env.VITE_NATIVE_API_BASE)
}

function configuredWebBase() {
  return trimBase(import.meta.env.VITE_API_BASE)
}

function containsMarker(value, markers) {
  const text = String(value || '').toLowerCase()
  return markers.some((marker) => text.includes(marker))
}

export function assertSeparatedApiBase(base, env = appEnv()) {
  const value = trimBase(base)
  if (!value) return value
  if (env === 'staging' && containsMarker(value, PRODUCTION_MARKERS)) {
    throw new Error('Staging cannot use the production API.')
  }
  if (env === 'production' && containsMarker(value, STAGING_MARKERS)) {
    throw new Error('Production cannot use the staging API.')
  }
  if (env === 'production' && value !== ANDROID_PRODUCTION_API_ORIGIN) {
    throw new Error('Production requires the configured Android production API origin.')
  }
  return value
}

function nativeCandidates() {
  const env = appEnv()
  const configured = configuredNativeBase()
  if (env === 'production') {
    return configured ? [assertSeparatedApiBase(configured, 'production')] : []
  }
  const staging = [
    configured,
    'http://10.0.2.2:5180',
    'http://127.0.0.1:5180',
    'http://192.168.1.179:5180',
  ]
  return [...new Set(staging.filter(Boolean).map((base) => assertSeparatedApiBase(base, env || 'staging')))]
}

async function probe(base) {
  const url = `${base}/api/heart`
  if (isNative()) {
    const { CapacitorHttp } = await import('@capacitor/core')
    const result = await CapacitorHttp.request({ url, method: 'GET' })
    if (result.status < 200 || result.status >= 300) return false
    const payload = typeof result.data === 'string'
      ? (() => {
          try { return JSON.parse(result.data) } catch { return null }
        })()
      : result.data
    return Array.isArray(payload?.topics)
  }
  const response = await fetch(url, { method: 'GET' })
  const type = response.headers.get('content-type') || ''
  if (!response.ok || !type.includes('application/json')) return false
  const payload = await response.json()
  return Array.isArray(payload?.topics)
}

export function apiBase() {
  if (resolvedBase !== null) return resolvedBase
  if (!isNative()) return configuredWebBase()
  return assertSeparatedApiBase(configuredNativeBase(), appEnv() || 'staging')
}

export async function ensureApiBase() {
  if (resolvedBase !== null) return resolvedBase
  if (resolving) return resolving
  resolving = (async () => {
    if (!isNative()) {
      resolvedBase = configuredWebBase()
      return resolvedBase
    }
    const candidates = nativeCandidates()
    for (const candidate of candidates) {
      try {
        if (await probe(candidate)) {
          resolvedBase = candidate
          return resolvedBase
        }
      } catch {
        /* Try the next staging candidate. Production never falls through to staging. */
      }
    }
    resolvedBase = candidates[0] || ''
    return resolvedBase
  })()
  try {
    return await resolving
  } finally {
    resolving = null
  }
}

export function apiUrl(path) {
  const suffix = String(path || '')
  const base = apiBase()
  if (isNative() && !base) {
    const error = new Error('The study service is not configured for this app.')
    error.code = 'api-base'
    throw error
  }
  return `${base}${suffix}`
}

export function resetApiBaseForTests() {
  resolvedBase = null
  resolving = null
}
