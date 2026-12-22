export const ANDROID_PRODUCTION_APP_ORIGIN = 'https://abidinganchor.com'
export const ANDROID_PRODUCTION_API_ORIGIN = 'https://www.abidinganchor.com'
export const ANDROID_PRODUCTION_SUPABASE_ORIGIN = 'https://trjnpqwcvfgiwypjzbjn.supabase.co'

const clientVariables = new Set([
  'VITE_APP_ENV',
  'VITE_NATIVE_API_BASE',
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_ANON_KEY',
  'VITE_SCRIPTURE_API',
])

export function verifyAndroidProductionConfig(env) {
  if (Object.keys(env).some((key) => key.startsWith('VITE_') && !clientVariables.has(key))) {
    throw new Error('Android production received an unexpected client environment variable.')
  }
  if (env.VITE_APP_ENV !== 'production' || env.VITE_NATIVE_API_BASE !== ANDROID_PRODUCTION_API_ORIGIN) {
    throw new Error('Android production requires the recorded production API origin.')
  }
  if (env.VITE_SUPABASE_URL !== ANDROID_PRODUCTION_SUPABASE_ORIGIN) {
    throw new Error('Android production requires the linked production Supabase project.')
  }

  // The linked deployment uses a project-scoped legacy anon JWT.
  // Decode its metadata to reject service-role keys and keys from another project.
  let claims
  try {
    const payload = env.VITE_SUPABASE_ANON_KEY?.split('.')[1]
    claims = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/')))
  } catch {
    throw new Error('Android production requires the linked project’s public anon key.')
  }
  if (claims.role !== 'anon' || claims.ref !== new URL(ANDROID_PRODUCTION_SUPABASE_ORIGIN).hostname.split('.')[0]) {
    throw new Error('Android production requires the linked project’s public anon key.')
  }
}
