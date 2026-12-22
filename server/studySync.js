import { createClient } from '@supabase/supabase-js'
import { mergeDocuments } from '../src/utils/studyNotebook.js'

export const STUDY_ENTRY_TYPE = 'study_library'
const MAX_BYTES = 180_000
const EMPTY_DOCUMENT = { notebooks: [], plans: [], opened: {}, history: [], updatedAt: null }

export async function handleStudySync({ method, headers, body, env = process.env, adminClient } = {}) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const token = String(headers?.authorization || headers?.Authorization || '').replace(/^Bearer\s+/i, '')
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (!token || !supabaseUrl || !serviceKey) return { status: 503, body: { error: 'Study notes cannot be opened right now.' } }
  let payload = {}
  try {
    payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  } catch {
    return { status: 400, body: { error: 'That study note could not be read.' } }
  }
  const admin = adminClient || createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData?.user) return { status: 401, body: { error: 'Sign in to open your study notes.' } }
  if (payload.messages || payload.journal || payload.userId) {
    return { status: 400, body: { error: 'Study notes stay on your account. They are not added to the shared library.' } }
  }
  const userId = userData.user.id
  try {
    if (payload.action === 'pull') {
      return { status: 200, body: { document: await readDocument(admin, userId) } }
    }
    if (payload.action === 'push') {
      const encoded = JSON.stringify(payload.document || {})
      if (encoded.length > MAX_BYTES) return { status: 400, body: { error: 'That study notebook is too large to sync.' } }
      const merged = mergeDocuments(await readDocument(admin, userId), payload.document || {})
      await writeDocument(admin, userId, merged)
      return { status: 200, body: { document: merged } }
    }
  } catch {
    return { status: 503, body: { error: 'Study notes could not be saved.' } }
  }
  return { status: 400, body: { error: 'Choose pull or push.' } }
}

function stripNullBytes(value) {
  if (typeof value === 'string') return value.replace(/\u0000/g, '')
  if (Array.isArray(value)) return value.map(stripNullBytes)
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, stripNullBytes(item)]))
  }
  return value
}

export function parseStudyDocument(value) {
  if (!value) return { ...EMPTY_DOCUMENT }
  if (typeof value === 'object') return mergeDocuments({ notebooks: [], plans: [], opened: {}, history: [] }, stripNullBytes(value))
  try {
    const parsed = JSON.parse(value)
    return mergeDocuments({ notebooks: [], plans: [], opened: {}, history: [] }, stripNullBytes(parsed))
  } catch {
    return { ...EMPTY_DOCUMENT }
  }
}

async function readDocument(admin, userId) {
  const stored = await admin.from('study_notebooks')
    .select('document')
    .eq('user_id', userId)
    .maybeSingle()
  if (!stored.error && stored.data?.document) return parseStudyDocument(stored.data.document)
  const leftover = await readLegacyJournalDocument(admin, userId)
  if (leftover) {
    await writeDocument(admin, userId, leftover)
    return leftover
  }
  if (stored.error) throw new Error('Study notes could not be read.')
  return { ...EMPTY_DOCUMENT }
}

async function readLegacyJournalDocument(admin, userId) {
  const result = await admin.from('journal_entries')
    .select('id, content, entry_type, verse_reference')
    .eq('user_id', userId)
    .eq('entry_type', STUDY_ENTRY_TYPE)
    .limit(1)
  if (result.error) return null
  const row = result.data?.[0]
  if (!row?.content) return null
  return parseStudyDocument(row.content)
}

async function writeDocument(admin, userId, document) {
  const payload = {
    user_id: userId,
    document: stripNullBytes(document),
    updated_at: new Date().toISOString(),
  }
  const stored = await admin.from('study_notebooks')
    .upsert(payload, { onConflict: 'user_id' })
  if (stored.error) throw new Error('Study notes could not be saved.')
  await admin.from('journal_entries')
    .delete()
    .eq('user_id', userId)
    .eq('entry_type', STUDY_ENTRY_TYPE)
}
