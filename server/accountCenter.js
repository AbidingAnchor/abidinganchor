import { requireUser } from './requireUser.js'

function studyDocument(rows, notebook) {
  if (notebook && typeof notebook === 'object') return notebook
  const row = (rows || []).find((item) => item.entry_type === 'study_library' && item.content)
  if (!row) return null
  try {
    const parsed = JSON.parse(row.content)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function isStudyLibraryRow(row) {
  if (!row) return false
  if (row.entry_type === 'study_library') return true
  if (String(row.verse_reference || '') === 'Study Studio') return true
  const content = String(row.content || '').trim()
  return content.startsWith('{') && content.includes('"notebooks"')
}

function parsedBody(body) {
  if (!body) return {}
  if (typeof body === 'string') {
    try { return JSON.parse(body || '{}') } catch { return null }
  }
  return body
}

async function cancelStripeSubscriptions(stripe, email) {
  if (!stripe?.customers?.list || !stripe?.subscriptions?.list || !stripe?.subscriptions?.cancel) {
    return { canceled: 0, unavailable: true }
  }
  const customers = await stripe.customers.list({ email, limit: 10 })
  let canceled = 0
  for (const customer of customers.data || []) {
    for (const status of ['active', 'trialing', 'past_due']) {
      const listed = await stripe.subscriptions.list({ customer: customer.id, status, limit: 100 })
      for (const subscription of listed.data || []) {
        await stripe.subscriptions.cancel(subscription.id)
        canceled += 1
      }
    }
  }
  return { canceled, unavailable: false }
}

export async function handleAccountExport({ method, headers, env, authorize = requireUser }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const auth = await authorize(headers, env)
  if (auth.error) return auth.error
  const id = auth.user.id
  const admin = auth.admin
  const [profile, journal, prayers, preferences, feedback, blocks, notebooks] = await Promise.all([
    admin.from('profiles').select('id, email, full_name, display_name, username, bio, favorite_verse, supporter_tier, is_supporter, is_founding_member, reading_streak, verses_read, created_at').eq('id', id).maybeSingle(),
    admin.from('journal_entries').select('id, content, verse, verse_reference, entry_type, mood, created_at').eq('user_id', id),
    admin.from('personal_prayers').select('id, prayer_text, answered, answered_at, created_at').eq('user_id', id),
    admin.from('user_preferences').select('*').eq('user_id', id).maybeSingle(),
    admin.from('feedback_messages').select('id, kind, message, created_at').eq('user_id', id),
    admin.from('blocked_users').select('blocked_id, created_at').eq('blocker_id', id),
    admin.from('study_notebooks').select('document').eq('user_id', id).maybeSingle(),
  ])
  const failure = [profile, journal, prayers].find((result) => result.error)
  if (failure) return { status: 503, body: { error: 'The export could not be prepared.' } }
  return {
    status: 200,
    body: {
      exported_at: new Date().toISOString(),
      profile: profile.data,
      journal: (journal.data || []).filter((row) => !isStudyLibraryRow(row)),
      study_studio: studyDocument(journal.data || [], notebooks.error ? null : notebooks.data?.document),
      prayers: prayers.data || [],
      preferences: preferences.error ? null : preferences.data,
      feedback: feedback.error ? [] : (feedback.data || []),
      blocked_user_ids: blocks.error ? [] : (blocks.data || []).map((row) => row.blocked_id),
    },
  }
}

export async function handleManageSubscription({ method, headers, body, env, stripe, authorize = requireUser }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const payload = parsedBody(body)
  if (!payload || payload.action !== 'cancel') {
    return { status: 400, body: { error: 'Choose cancel to stop a monthly Stripe subscription.' } }
  }
  const auth = await authorize(headers, env)
  if (auth.error) return auth.error
  const email = auth.user.email || ''
  if (!email) return { status: 400, body: { error: 'This account has no email to match a subscription.' } }
  try {
    const result = await cancelStripeSubscriptions(stripe, email)
    if (result.unavailable) {
      return { status: 503, body: { error: 'Stripe cancellation is unavailable right now. No account was changed.' } }
    }
    return {
      status: 200,
      body: {
        canceled: result.canceled,
        message: result.canceled > 0
          ? 'The monthly Stripe subscription has been canceled effective immediately. Access ends now and there will be no further charges.'
          : 'No active Stripe subscription was found for this email. A Google Play subscription must be canceled in Google Play.',
      },
    }
  } catch {
    return { status: 503, body: { error: 'Stripe could not cancel the subscription. The account was not changed.' } }
  }
}

export async function handleAccountDelete({ method, headers, body, env, stripe, authorize = requireUser }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const payload = parsedBody(body)
  if (!payload || payload.confirm !== 'DELETE') {
    return { status: 400, body: { error: 'Type DELETE to confirm account removal.' } }
  }
  const auth = await authorize(headers, env)
  if (auth.error) return auth.error
  const profile = await auth.admin.from('profiles').select('supporter_tier').eq('id', auth.user.id).maybeSingle()
  const tier = profile.data?.supporter_tier || 'free'
  if (tier === 'monthly' && payload.playAcknowledged !== true) {
    return {
      status: 409,
      body: {
        code: 'play_cancel_required',
        error: 'A monthly membership can also be billed by Google Play. Cancel that subscription in Google Play, then confirm here. Nothing was deleted.',
      },
    }
  }
  try {
    const result = await cancelStripeSubscriptions(stripe, auth.user.email || '')
    if (result.unavailable) {
      return { status: 503, body: { error: 'Stripe could not be checked, so the account was not deleted.' } }
    }
  } catch {
    return { status: 503, body: { error: 'The Stripe subscription could not be canceled, so the account was not deleted.' } }
  }
  const removed = await auth.admin.auth.admin.deleteUser(auth.user.id)
  if (removed.error) return { status: 503, body: { error: 'The account could not be deleted. Billing changes already made are not reversed automatically.' } }
  return { status: 200, body: { deleted: true } }
}

export async function handleDeletionRequest({ method, body, env }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const payload = parsedBody(body)
  const email = String(payload?.email || '').trim().toLowerCase()
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return { status: 400, body: { error: 'Enter the email address on the account.' } }
  }
  const { createClient } = await import('@supabase/supabase-js')
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL || ''
  const key = env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY || ''
  if (!url || !key) return { status: 503, body: { error: 'Requests are unavailable right now.' } }
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const saved = await admin.from('account_deletion_requests').insert({
    email,
    note: String(payload?.note || '').slice(0, 500) || null,
  })
  if (saved.error) return { status: 503, body: { error: 'The request could not be saved.' } }
  return {
    status: 200,
    body: { received: true, message: 'The request is recorded. Sign in to delete the account immediately and cancel a Stripe subscription first.' },
  }
}
