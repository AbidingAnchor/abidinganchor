import { supabase } from './supabase'

function ownRow(payload) {
  if (!payload || typeof payload !== 'object') return null
  return Array.isArray(payload) ? payload[0] : payload
}

export async function readOwnProfile(userId, columns) {
  if (!userId) return { data: null, error: null }
  const own = await supabase.rpc('get_own_profile')
  const row = own.error ? null : ownRow(own.data)
  if (row && (!row.id || row.id === userId)) {
    if (!columns) return { data: row, error: null }
    const data = {}
    for (const column of columns) data[column] = row[column]
    return { data, error: null }
  }
  const selected = columns ? columns.join(',') : '*'
  return supabase.from('profiles').select(selected).eq('id', userId).maybeSingle()
}
