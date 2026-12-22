import { apiFetch } from './apiFetch'
import { readApiJson } from './apiJson'
import { supabase } from '../lib/supabase'

async function readOkJson(response, fallback) {
  const payload = await readApiJson(response).catch(() => null)
  if (!response.ok || !payload) {
    const error = new Error(payload?.error || fallback)
    error.status = response.status
    error.limit = payload?.limit
    error.detail = payload?.detail || ''
    error.code = payload?.code || ''
    throw error
  }
  return payload
}

export async function postCompanion(body) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) {
    const error = new Error('auth')
    error.status = 401
    throw error
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    const error = new Error('offline')
    error.status = 0
    throw error
  }

  const response = await apiFetch('/api/ai-companion', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  return readOkJson(response, 'companion')
}

export async function postStudy(body) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) {
    const error = new Error('auth')
    error.status = 401
    throw error
  }
  const response = await apiFetch('/api/study-studio', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  const payload = await readOkJson(response, 'study')
  if (body?.action === 'study' && !payload?.study) {
    throw new Error('That study did not come back.')
  }
  if (body?.action === 'plan' && !payload?.plan) {
    throw new Error('That study plan did not come back.')
  }
  if (body?.action === 'access' && !Object.prototype.hasOwnProperty.call(payload, 'access')) {
    throw new Error('Study Studio did not open. Please try again.')
  }
  return payload
}

export async function postStudySync(body) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  if (!token) {
    const error = new Error('auth')
    error.status = 401
    throw error
  }
  const response = await apiFetch('/api/study-sync', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  })
  return readOkJson(response, 'sync')
}
