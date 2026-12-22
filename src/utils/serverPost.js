import { apiFetch } from './apiFetch'
import { supabase } from '../lib/supabase'

export async function postServer(path, body) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token || ''
  return apiFetch(path, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  })
}
