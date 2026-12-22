import { createClient } from '@supabase/supabase-js'

export function bearerToken(headers = {}) {
  const raw = headers.authorization || headers.Authorization || ''
  const match = /^Bearer\s+(\S+)$/i.exec(String(raw))
  return match?.[1] || ''
}

export function serviceCredentials(env = {}) {
  return {
    url: env.SUPABASE_URL || env.VITE_SUPABASE_URL || '',
    key: env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
  }
}

export async function requireUser(headers, env = process.env) {
  const token = bearerToken(headers)
  const { url, key } = serviceCredentials(env)
  if (!token || !url || !key) {
    return { error: { status: 503, body: { error: 'This action is unavailable right now.' } } }
  }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data, error } = await admin.auth.getUser(token)
  if (error || !data?.user) {
    return { error: { status: 401, body: { error: 'Sign in required.' } } }
  }
  return { admin, user: data.user }
}
