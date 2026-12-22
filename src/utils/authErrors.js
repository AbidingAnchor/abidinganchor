/**
 * Human-readable copy for Supabase Auth errors. Never surface raw GoTrue
 * messages such as "Unsupported provider: provider is not enabled".
 */
const GENERIC_AUTH_ERROR = 'Something went wrong. Please try again.'

function readAuthErrorParts(error) {
  if (error == null) return { raw: '', code: '', status: '' }
  if (typeof error === 'string') return { raw: error, code: '', status: '' }
  const raw = error.message != null
    ? String(error.message)
    : error.msg != null
      ? String(error.msg)
      : error.error_description != null
        ? String(error.error_description)
        : error.error != null
          ? String(error.error)
          : ''
  const code = error.code != null
    ? String(error.code)
    : error.error_code != null
      ? String(error.error_code)
      : ''
  const status = error.status != null ? String(error.status) : ''
  return { raw, code, status }
}

export function formatAuthErrorMessage(error) {
  const { raw, code, status } = readAuthErrorParts(error)
  const combined = `${code} ${status} ${raw}`.toLowerCase()

  if (
    code === 'email_not_confirmed' ||
    combined.includes('email_not_confirmed') ||
    combined.includes('email not confirmed')
  ) {
    return 'Please check your email to confirm your account before signing in.'
  }

  if (
    combined.includes('provider is not enabled') ||
    combined.includes('unsupported provider') ||
    combined.includes('validation_failed') && combined.includes('provider')
  ) {
    return 'Google sign-in is unavailable right now. Please use email and password.'
  }

  if (
    combined.includes('redirect') && (combined.includes('not allowed') || combined.includes('invalid'))
  ) {
    return 'Google sign-in could not finish on this device. Please use email and password.'
  }

  if (
    combined.includes('access_denied') ||
    combined.includes('user cancelled') ||
    combined.includes('user canceled') ||
    combined.includes('popup closed')
  ) {
    return 'Google sign-in was cancelled. You can try again or use email and password.'
  }

  if (
    code === 'invalid_credentials' ||
    combined.includes('invalid login credentials') ||
    combined.includes('invalid_credentials')
  ) {
    return 'Email or password is incorrect.'
  }

  if (
    combined.includes('user already registered') ||
    combined.includes('already been registered') ||
    combined.includes('email_exists')
  ) {
    return 'An account with this email already exists. Please sign in.'
  }

  if (
    combined.includes('unable to validate email') ||
    combined.includes('invalid email') ||
    combined.includes('email_address_invalid')
  ) {
    return 'Please enter a valid email address.'
  }

  if (
    combined.includes('password should be at least') ||
    combined.includes('password is known to be weak') ||
    combined.includes('weak_password')
  ) {
    return 'Please choose a stronger password with at least 6 characters.'
  }

  if (
    combined.includes('signup is disabled') ||
    combined.includes('signups not allowed')
  ) {
    return 'New accounts cannot be created right now. Please try again later.'
  }

  if (
    combined.includes('user is banned') ||
    combined.includes('user_banned')
  ) {
    return 'This account cannot sign in. Please contact support if you need help.'
  }

  if (
    combined.includes('over_request_rate_limit') ||
    combined.includes('rate limit') ||
    combined.includes('too many requests') ||
    status === '429'
  ) {
    return 'Too many attempts. Please wait a moment and try again.'
  }

  if (
    combined.includes('failed to fetch') ||
    combined.includes('network') ||
    combined.includes('timeout') ||
    combined.includes('offline')
  ) {
    return 'Could not reach the sign-in service. Check your connection and try again.'
  }

  if (
    combined.includes('otp_expired') ||
    combined.includes('flow_state') ||
    combined.includes('invalid request') ||
    combined.includes('code verifier')
  ) {
    return 'This sign-in link is no longer valid. Please try again.'
  }

  return GENERIC_AUTH_ERROR
}

export function readAuthCallbackError(search = '', hash = '') {
  const query = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search)
  const fragment = new URLSearchParams((hash || '').replace(/^#/, ''))
  const code = query.get('error') || fragment.get('error') || query.get('error_code') || fragment.get('error_code') || ''
  const description = query.get('error_description') || fragment.get('error_description') || query.get('msg') || ''
  if (!code && !description) return null
  return { code, message: description || code }
}
