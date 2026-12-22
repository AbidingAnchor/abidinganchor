import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { getCachedSession, supabase } from '../lib/supabase'
import { clearAbidingAnchorUserStorage } from '../utils/userStorage'
import { formatAuthErrorMessage } from '../utils/authErrors'
import '../styles/sanctuary-account.css'

function captureRecoveryHintFromUrl() {
  if (typeof window === 'undefined') return { hash: '', search: '' }
  return { hash: window.location.hash || '', search: window.location.search || '' }
}

function hashLooksLikeRecovery(hash) {
  const h = (hash || '').replace(/^#/, '')
  return /type=recovery|type%3Drecovery/i.test(h) && /access_token=/i.test(h)
}

export default function ResetPassword() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [linkStatus, setLinkStatus] = useState('checking') // checking | ready | invalid
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fieldError, setFieldError] = useState('')
  const [submitError, setSubmitError] = useState('')
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const recoverySeenRef = useRef(false)
  const urlHintRef = useRef(captureRecoveryHintFromUrl())
  const verifyStartedRef = useRef(false)

  const markReady = useCallback(() => {
    recoverySeenRef.current = true
    setLinkStatus((s) => (s === 'invalid' ? s : 'ready'))
  }, [])

  const markInvalid = useCallback(() => {
    setLinkStatus((s) => (s === 'ready' ? s : 'invalid'))
  }, [])

  // Query-string recovery (e.g. token_hash + type=recovery)
  useEffect(() => {
    const tokenHash = searchParams.get('token_hash') || searchParams.get('token')
    const type = searchParams.get('type')
    if (!tokenHash || type !== 'recovery' || verifyStartedRef.current) return
    verifyStartedRef.current = true
    let cancelled = false
    ;(async () => {
      const { error } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: tokenHash })
      if (cancelled) return
      if (error) {
        console.error('Recovery verifyOtp:', error)
        markInvalid()
        return
      }
      markReady()
    })()
    return () => {
      cancelled = true
    }
  }, [searchParams, markInvalid, markReady])

  // Hash recovery (implicit) — PASSWORD_RECOVERY event + fallback polling
  useEffect(() => {
    const hadRecoveryHash = hashLooksLikeRecovery(urlHintRef.current.hash)

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' && session) markReady()
    })

    let cancelled = false
    const finalize = async (stage) => {
      if (cancelled || recoverySeenRef.current) return

      const session = await getCachedSession({ forceRefresh: true })
      if (cancelled || recoverySeenRef.current) return

      const hasQueryRecovery =
        (searchParams.get('token_hash') || searchParams.get('token')) &&
        searchParams.get('type') === 'recovery'

      if (hasQueryRecovery) return

      if (session && hadRecoveryHash) {
        markReady()
        return
      }

      if (!hadRecoveryHash) {
        markInvalid()
        return
      }

      if (hadRecoveryHash && !session && stage === 'final') markInvalid()
    }

    const t1 = setTimeout(() => finalize('poll'), 120)
    const t2 = setTimeout(() => finalize('poll'), 900)
    const t3 = setTimeout(() => finalize('final'), 3500)

    return () => {
      cancelled = true
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
      subscription.unsubscribe()
    }
  }, [searchParams, markInvalid, markReady])

  useEffect(() => {
    if (!success) return
    const t = setTimeout(() => navigate('/auth', { replace: true }), 3000)
    return () => clearTimeout(t)
  }, [success, navigate])

  const handleSubmit = async (e) => {
    e.preventDefault()
    setFieldError('')
    setSubmitError('')
    if (password !== confirmPassword) {
      setFieldError(t('auth.resetMismatch'))
      return
    }
    if (!password.trim()) {
      setFieldError(t('auth.resetRequired'))
      return
    }
    if (password.length < 6) {
      setFieldError(t('auth.resetShort'))
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error
      clearAbidingAnchorUserStorage()
      await supabase.auth.signOut()
      setSuccess(true)
    } catch (err) {
      console.error('Update password:', err)
      setSubmitError(formatAuthErrorMessage(err) || t('auth.resetFailed'))
    } finally {
      setLoading(false)
    }
  }

  const showForm = linkStatus === 'ready' && !success

  return (
    <div
      className="sanctuary-account sanctuary-reset"
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        padding: 'max(24px, env(safe-area-inset-top)) 20px max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <header style={{ textAlign: 'center', margin: '48px 0 16px' }}>
        <img src="/Logo.png" alt="" className="sanctuary-auth-logo" />
        <p className="sanctuary-auth-kicker">{t('legal.anchoredInWord')}</p>
        <h1>{t('auth.resetTitle')}</h1>
      </header>

      <article className="sanctuary-guest-card" style={{ position: 'relative' }}>
        <h2>{t('auth.resetChoose')}</h2>

        {linkStatus === 'checking' ? <p>{t('auth.resetVerifying')}</p> : null}

        {linkStatus === 'invalid' ? <p className="sanctuary-auth-error">{t('auth.resetExpired')}</p> : null}

        {success ? <p className="sanctuary-auth-ok">{t('auth.resetUpdated')}</p> : null}

        {showForm ? (
          <form onSubmit={handleSubmit} className="mt-4 grid gap-3">
            <label className="sanctuary-auth-field">
              <span>{t('auth.resetNewPassword')}</span>
              <input
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                type="password"
                className="app-input"
                autoComplete="new-password"
              />
            </label>
            <label className="sanctuary-auth-field">
              <span>{t('auth.resetConfirm')}</span>
              <input
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                type="password"
                className="app-input"
                autoComplete="new-password"
              />
            </label>
            <button type="submit" className="btn-primary w-full" disabled={loading} style={{ opacity: loading ? 0.55 : 1 }}>
              {loading ? t('auth.pleaseWait') : t('auth.resetSubmit')}
            </button>
            {fieldError ? <p className="sanctuary-auth-error">{fieldError}</p> : null}
            {submitError ? <p className="sanctuary-auth-error">{submitError}</p> : null}
          </form>
        ) : null}
      </article>

    </div>
  )
}
