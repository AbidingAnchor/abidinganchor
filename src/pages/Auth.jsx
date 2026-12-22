import { useState, useEffect, useRef, useMemo } from 'react'
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import LoadingScreen from '../components/LoadingScreen'
import { formatAuthErrorMessage, readAuthCallbackError } from '../utils/authErrors'
import { supabase } from '../lib/supabase'
import i18n, { LANGUAGE_STORAGE_KEY } from '../i18n'
import '../styles/sanctuary-account.css'
import { setGuestBrowse } from '../utils/guestBrowse'
import { Capacitor } from '@capacitor/core'
import { BookOpen, Flame, HandHeart, Sparkles } from 'lucide-react'

const AUTH_LANG_OPTIONS = [
  { code: 'en', label: 'English' },
  { code: 'es', label: 'Español' },
  { code: 'pt', label: 'Português' },
  { code: 'fr', label: 'Français' },
  { code: 'de', label: 'Deutsch' },
  { code: 'tl', label: 'Filipino' },
  { code: 'ko', label: '한국어' },
  { code: 'hi', label: 'हिन्दी' },
  { code: 'it', label: 'Italiano' },
  { code: 'ru', label: 'Русский' },
  { code: 'ro', label: 'Română' },
  { code: 'zh', label: '中文' },
]

const FEATURE_ITEMS = [
  { Icon: BookOpen, titleKey: 'auth.pillBibleReader', descKey: 'auth.pillBibleReaderDesc' },
  { Icon: HandHeart, titleKey: 'auth.pillGuidedPrayers', descKey: 'auth.pillGuidedPrayersDesc' },
  { Icon: Flame, titleKey: 'auth.pillDailyStreak', descKey: 'auth.pillDailyStreakDesc' },
  { Icon: Sparkles, titleKey: 'auth.pillAiCompanion', descKey: 'auth.pillAiCompanionDesc' },
]

const VERSE_ROTATE_MS = 5200
const VERSE_FADE_MS = 520

function AuthField({ id, label, ...props }) {
  return (
    <label className="sanctuary-auth-field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} {...props} />
    </label>
  )
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
}

async function googleProviderEnabled() {
  const url = import.meta.env.VITE_SUPABASE_URL
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !key) return false
  try {
    const response = await fetch(`${url}/auth/v1/settings`, {
      headers: {
        apikey: key,
        Authorization: `Bearer ${key}`,
      },
    })
    if (!response.ok) return false
    const settings = await response.json()
    return settings?.external?.google === true
  } catch {
    return false
  }
}

async function readAuthorizeFailure(authorizeUrl) {
  try {
    const response = await fetch(authorizeUrl, { method: 'GET', redirect: 'manual' })
    if (response.type === 'opaqueredirect' || (response.status >= 300 && response.status < 400) || response.ok) {
      return null
    }
    const payload = await response.json().catch(() => null)
    return payload || { message: 'provider is not enabled' }
  } catch {
    return null
  }
}

export default function Auth() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const { user, profile, loading: authLoading, signIn, signUp } = useAuth()
  const [authView, setAuthView] = useState('signIn')
  const [signInEmail, setSignInEmail] = useState('')
  const [signInPassword, setSignInPassword] = useState('')
  const [signUpDisplayName, setSignUpDisplayName] = useState('')
  const [signUpEmail, setSignUpEmail] = useState('')
  const [signUpPassword, setSignUpPassword] = useState('')
  const [signUpConfirmPassword, setSignUpConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [loading, setLoading] = useState(false)
  const [currentVerseIndex, setCurrentVerseIndex] = useState(0)
  const [verseOpacity, setVerseOpacity] = useState(1)
  const [latestUpdates, setLatestUpdates] = useState([])
  const [showDesktopUpdates, setShowDesktopUpdates] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false,
  )

  const verses = useMemo(() => {
    const raw = t('auth.verses', { returnObjects: true })
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.map((row) => ({
        text: row?.text ?? '',
        reference: row?.ref ?? row?.reference ?? '',
      }))
    }
    return [
      { text: 'He is like a tree planted by streams of water', reference: 'Psalm 1:3' },
      { text: 'The Lord is my shepherd, I shall not want', reference: 'Psalm 23:1' },
    ]
  }, [t, i18n.language])

  useEffect(() => {
    setCurrentVerseIndex(0)
    setVerseOpacity(1)
  }, [verses])

  useEffect(() => {
    if (verses.length === 0) return undefined
    const interval = setInterval(() => {
      setVerseOpacity(0)
      if (verseSwapTimeoutRef.current) {
        clearTimeout(verseSwapTimeoutRef.current)
      }
      verseSwapTimeoutRef.current = setTimeout(() => {
        setCurrentVerseIndex((prev) => (prev + 1) % verses.length)
        setVerseOpacity(1)
      }, VERSE_FADE_MS)
    }, VERSE_ROTATE_MS)
    return () => {
      clearInterval(interval)
      if (verseSwapTimeoutRef.current) {
        clearTimeout(verseSwapTimeoutRef.current)
        verseSwapTimeoutRef.current = null
      }
    }
  }, [verses.length])

  useEffect(() => {
    let active = true
    const loadUpdates = async () => {
      try {
        const { data, error } = await supabase
          .from('app_updates')
          .select('id, version, title, features, created_at')
          .order('created_at', { ascending: false })
          .limit(3)
        if (error) throw error
        if (active) setLatestUpdates(data || [])
      } catch {
        if (active) setLatestUpdates([])
      }
    }
    loadUpdates()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    const onResize = () => setShowDesktopUpdates(window.innerWidth >= 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const html = document.documentElement
    const root = document.getElementById('root')
    html.classList.add('sanctuary-auth-route')
    const prevHtmlOverscroll = html.style.overscrollBehavior
    html.style.overscrollBehavior = 'none'

    const callbackError = readAuthCallbackError(window.location.search, window.location.hash)
    const queryError = searchParams.get('authError')
    if (callbackError || queryError) {
      setError(formatAuthErrorMessage(callbackError || { message: queryError }))
      if (queryError) {
        const next = new URLSearchParams(searchParams)
        next.delete('authError')
        setSearchParams(next, { replace: true })
      }
    }

    const updateKeyboardInset = () => {
      const viewport = window.visualViewport
      const visibleHeight = viewport?.height ?? window.innerHeight
      const offsetTop = viewport?.offsetTop ?? 0
      const keyboard = Math.max(0, window.innerHeight - visibleHeight - offsetTop)
      html.style.setProperty('--auth-keyboard', `${Math.round(keyboard)}px`)
      html.style.setProperty('--auth-vvh', `${Math.round(visibleHeight)}px`)
    }

    const onFocusIn = (event) => {
      const target = event.target
      if (!(target instanceof HTMLElement)) return
      if (!target.matches('input, select, textarea')) return
      window.setTimeout(() => {
        target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
        updateKeyboardInset()
      }, 280)
    }

    updateKeyboardInset()
    window.visualViewport?.addEventListener('resize', updateKeyboardInset)
    window.visualViewport?.addEventListener('scroll', updateKeyboardInset)
    window.addEventListener('resize', updateKeyboardInset)
    document.addEventListener('focusin', onFocusIn)

    return () => {
      html.style.overscrollBehavior = prevHtmlOverscroll
      html.style.removeProperty('--auth-keyboard')
      html.style.removeProperty('--auth-vvh')
      window.visualViewport?.removeEventListener('resize', updateKeyboardInset)
      window.visualViewport?.removeEventListener('scroll', updateKeyboardInset)
      window.removeEventListener('resize', updateKeyboardInset)
      document.removeEventListener('focusin', onFocusIn)
      if (root) root.scrollTop = 0
    }
  }, [searchParams, setSearchParams])

  const verseSwapTimeoutRef = useRef(null)

  if (user) {
    if (authLoading) return <LoadingScreen />
    let pendingInvite = ''
    try {
      pendingInvite = sessionStorage.getItem('pendingInviteCode') || ''
    } catch {
      pendingInvite = ''
    }
    if (/^[A-Za-z0-9-]{4,32}$/.test(pendingInvite)) {
      try {
        sessionStorage.removeItem('pendingInviteCode')
      } catch {
        /* the invite link still carries the code */
      }
      return <Navigate to={`/join/${pendingInvite}`} replace />
    }
    const onboarded = profile?.onboarding_complete === true
    return <Navigate to={onboarded ? '/' : '/onboarding'} replace />
  }

  const cleanSignInEmail = signInEmail.trim().toLowerCase()
  const cleanSignUpEmail = signUpEmail.trim().toLowerCase()
  const activeLanguage = (i18n.resolvedLanguage || i18n.language || 'en').slice(0, 2)

  const setLanguage = async (code) => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, code)
    } catch {
      /* ignore */
    }
    await i18n.changeLanguage(code)
  }

  const handleContinueGuest = () => {
    setGuestBrowse(true)
    navigate('/read')
  }

  const handleGoogleSignIn = async () => {
    setError('')
    setSuccess('')
    setLoading(true)
    const redirectTo = Capacitor.isNativePlatform()
      ? `${import.meta.env.VITE_SUPABASE_URL}/auth/v1/callback`
      : window.location.origin + '/auth/callback'
    const googleEnabled = await googleProviderEnabled()
    if (!googleEnabled) {
      setError(formatAuthErrorMessage({ message: 'Unsupported provider: provider is not enabled' }))
      setLoading(false)
      return
    }
    const { data, error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: true,
      },
    })
    if (oauthError || !data?.url) {
      setError(formatAuthErrorMessage(oauthError || { message: 'oauth unavailable' }))
      setLoading(false)
      return
    }
    const authorizeFailure = await readAuthorizeFailure(data.url)
    if (authorizeFailure) {
      setError(formatAuthErrorMessage(authorizeFailure))
      setLoading(false)
      return
    }
    window.location.assign(data.url)
  }

  const handleSignIn = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    if (!cleanSignInEmail) return setError(t('auth.errors.emailRequired'))
    if (!isValidEmail(cleanSignInEmail)) return setError(t('auth.errors.emailInvalid'))
    if (!signInPassword.trim()) return setError(t('auth.errors.passwordRequired'))
    setLoading(true)
    const { error: signInError } = await signIn(cleanSignInEmail, signInPassword)
    if (signInError) setError(formatAuthErrorMessage(signInError))
    setLoading(false)
  }

  const handleSignUp = async (event) => {
    event.preventDefault()
    setError('')
    setSuccess('')
    const name = signUpDisplayName.trim()
    if (!name) return setError(t('auth.errors.displayNameRequired'))
    if (!cleanSignUpEmail) return setError(t('auth.errors.emailRequired'))
    if (!isValidEmail(cleanSignUpEmail)) return setError(t('auth.errors.emailInvalid'))
    if (!signUpPassword.trim()) return setError(t('auth.errors.passwordRequired'))
    if (signUpPassword.length < 6) return setError(t('auth.errors.passwordTooShort'))
    if (signUpPassword !== signUpConfirmPassword) {
      return setError(t('auth.errors.passwordMismatch'))
    }
    if (name.toLowerCase() === cleanSignUpEmail) {
      return setError(t('auth.errors.displayNameEmail'))
    }
    if (name.includes('@')) {
      return setError(t('auth.errors.displayNameLooksEmail'))
    }
    setLoading(true)
    const { error: signUpError } = await signUp(cleanSignUpEmail, signUpPassword, name)
    if (signUpError) {
      setError(formatAuthErrorMessage(signUpError))
      setLoading(false)
    } else {
      // Auto-login after successful signup
      const { error: signInError } = await signIn(cleanSignUpEmail, signUpPassword)
      if (signInError) {
        setError(formatAuthErrorMessage(signInError))
        setLoading(false)
      }
      // If successful, AuthContext will handle redirect to Home/onboarding
    }
  }

  const verseRow = verses[currentVerseIndex] || { text: '', reference: '' }
  const busyButton = loading ? { opacity: 0.6, cursor: 'not-allowed' } : undefined

  return (
    <div className="sanctuary-auth">
      <div className="sanctuary-sunrise-clouds" aria-hidden="true">
        <div className="sanctuary-cloud-layer sanctuary-cloud-layer-far">
          <span className="sanctuary-cloud-pass" />
          <span className="sanctuary-cloud-pass" />
        </div>
        <div className="sanctuary-cloud-layer sanctuary-cloud-layer-near">
          <span className="sanctuary-cloud-pass" />
          <span className="sanctuary-cloud-pass" />
        </div>
      </div>
      <div className="sanctuary-auth-layout">
        <div className="sanctuary-auth-brand-col">
        <section className="sanctuary-auth-brand sanctuary-auth-brand-head">
          <img src="/Logo.png" alt={t('auth.logoAlt')} className="sanctuary-auth-logo" />
          <p className="sanctuary-auth-kicker">{t('legal.anchoredInWord')}</p>
          <h1>{t('auth.brandTitle')}</h1>
          <p className="sanctuary-auth-tagline">{t('auth.tagline')}</p>
          <label className="sanctuary-auth-langs sanctuary-auth-lang-select">
            <span className="sr-only">{i18n.t('settings.uiLanguage', { defaultValue: 'App language' })}</span>
            <select
              value={AUTH_LANG_OPTIONS.some((opt) => opt.code === activeLanguage) ? activeLanguage : 'en'}
              aria-label={i18n.t('settings.uiLanguage', { defaultValue: 'App language' })}
              onChange={(event) => setLanguage(event.target.value)}
            >
              {AUTH_LANG_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </section>

        <section className="sanctuary-auth-brand sanctuary-auth-brand-extra">
          <div className="sanctuary-auth-features">
            {FEATURE_ITEMS.map((item) => (
              <div key={item.titleKey} className="sanctuary-auth-feature">
                <span aria-hidden>
                  <item.Icon size={18} aria-hidden="true" />
                </span>
                <strong>{t(item.titleKey)}</strong>
                <small>{t(item.descKey)}</small>
              </div>
            ))}
          </div>
          <p className="sanctuary-auth-tagline">{t('auth.socialProof')}</p>
          <p className="sanctuary-auth-verse" style={{ opacity: verseOpacity, transition: `opacity ${VERSE_FADE_MS}ms ease-in-out` }}>
            &ldquo;{verseRow.text}&rdquo;
            <cite>{verseRow.reference}</cite>
          </p>
        </section>
        </div>

        <section className="sanctuary-auth-panel">
          <article className="sanctuary-auth-card">
            <h2>{authView === 'signIn' ? t('auth.signIn') : t('auth.createAccount')}</h2>
            {authView === 'signIn' ? (
              <>
                <form onSubmit={handleSignIn} noValidate>
                  <AuthField
                    id="sign-in-email"
                    label={t('auth.email')}
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    type="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="email"
                    spellCheck={false}
                  />
                  <AuthField
                    id="sign-in-password"
                    label={t('auth.password')}
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    type="password"
                    autoComplete="current-password"
                  />
                  <button type="submit" className="sanctuary-auth-primary" disabled={loading} style={busyButton}>
                    {loading ? t('auth.pleaseWait') : t('auth.signIn')}
                  </button>
                </form>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setError('')
                    setSuccess('')
                    setAuthView('signUp')
                  }}
                  className="sanctuary-auth-secondary"
                  style={busyButton}
                >
                  {t('auth.createFreeAccount')}
                </button>
                <button type="button" className="sanctuary-auth-quiet" disabled={loading} onClick={handleContinueGuest} style={busyButton}>
                  {t('auth.continueAsGuest')}
                </button>
                <p className="sanctuary-auth-note">{t('auth.continueAsGuestHint')}</p>
              </>
            ) : (
              <>
                <form onSubmit={handleSignUp} noValidate>
                  <AuthField
                    id="sign-up-name"
                    label={t('auth.displayName')}
                    value={signUpDisplayName}
                    onChange={(e) => setSignUpDisplayName(e.target.value)}
                    type="text"
                    autoCapitalize="words"
                    autoCorrect="off"
                    autoComplete="nickname"
                    spellCheck={false}
                  />
                  <AuthField
                    id="sign-up-email"
                    label={t('auth.email')}
                    value={signUpEmail}
                    onChange={(e) => setSignUpEmail(e.target.value)}
                    type="email"
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="email"
                    spellCheck={false}
                  />
                  <AuthField
                    id="sign-up-password"
                    label={t('auth.password')}
                    value={signUpPassword}
                    onChange={(e) => setSignUpPassword(e.target.value)}
                    type="password"
                    autoComplete="new-password"
                  />
                  <AuthField
                    id="sign-up-confirm"
                    label={t('auth.confirmPassword')}
                    value={signUpConfirmPassword}
                    onChange={(e) => setSignUpConfirmPassword(e.target.value)}
                    type="password"
                    autoComplete="new-password"
                  />
                  <button type="submit" className="sanctuary-auth-primary" disabled={loading} style={busyButton}>
                    {loading ? t('auth.pleaseWait') : t('auth.createAccount')}
                  </button>
                </form>
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => {
                    setError('')
                    setSuccess('')
                    setAuthView('signIn')
                  }}
                  className="sanctuary-auth-secondary"
                  style={busyButton}
                >
                  {t('auth.backToSignIn')}
                </button>
              </>
            )}
            {error ? <p className="sanctuary-auth-error">{error}</p> : null}
            {success ? <p className="sanctuary-auth-ok">{success}</p> : null}
          </article>
          <div className="sanctuary-auth-divider">{t('auth.or')}</div>
          <button type="button" className="sanctuary-auth-google" disabled={loading} onClick={handleGoogleSignIn} style={busyButton}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <path d="M17.64 9.2c0-.637-.057-1.251-.164-1.84H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908C16.658 14.252 17.64 11.9 17.64 9.2z" fill="#4285F4"/>
              <path d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18z" fill="#34A853"/>
              <path d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332z" fill="#FBBC05"/>
              <path d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 6.29C4.672 4.163 6.656 3.58 9 3.58z" fill="#EA4335"/>
            </svg>
            {t('auth.continueWithGoogle')}
          </button>
          <p className="sanctuary-auth-note">{t('auth.freeForever')}</p>
        </section>
      </div>
    </div>
  )
}
