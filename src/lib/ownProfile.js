import { supabase } from './supabase'

// These columns moved off profiles into profile_moderation (see
// 20261219050000_restrict_moderation_fields.sql). The RPC fallback below has
// to fetch them from there, not from profiles, or Postgres rejects the query
// outright (the column no longer exists on that table).
const MODERATION_COLUMNS = new Set(['role', 'is_banned', 'muted_until', 'banned_at'])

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

  // Fallback path (only reached if the RPC call itself failed/errored).
  const profileColumns = (columns || []).filter((c) => !MODERATION_COLUMNS.has(c))
  const moderationColumns = (columns || []).filter((c) => MODERATION_COLUMNS.has(c))

  const profileSelect = columns ? (profileColumns.length ? profileColumns.join(',') : 'id') : '*'
  const profileResult = await supabase.from('profiles').select(profileSelect).eq('id', userId).maybeSingle()
  if (profileResult.error || !moderationColumns.length) return profileResult

  const modResult = await supabase
    .from('profile_moderation')
    .select(moderationColumns.join(','))
    .eq('user_id', userId)
    .maybeSingle()
  if (modResult.error) return modResult

  return {
    data: { ...(profileResult.data || {}), ...(modResult.data || {}) },
    error: null,
  }
}
