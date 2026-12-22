import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import '../styles/sanctuary-account.css'

const GuestSignupModalContext = createContext(null)

function GuestSignupModal({ open, onClose, onSignUp, onMaybeLater }) {
  const { t } = useTranslation()

  useEffect(() => {
    if (!open) return
    const onKey = (e) => {
      if (e.key === 'Escape') onMaybeLater()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onMaybeLater])

  if (!open || typeof document === 'undefined') return null

  return createPortal(
    <div className="sanctuary-guest" role="dialog" aria-modal="true" aria-labelledby="guest-signup-modal-title" onClick={onMaybeLater}>
      <article className="sanctuary-guest-card" onClick={(e) => e.stopPropagation()}>
        <h2 id="guest-signup-modal-title">{t('guest.modalTitle')}</h2>
        <p>{t('guest.modalSubtitle')}</p>
        <button type="button" data-primary="true" onClick={onSignUp}>{t('guest.signUpFree')}</button>
        <button type="button" onClick={onMaybeLater}>{t('guest.maybeLater')}</button>
      </article>
    </div>,
    document.body,
  )
}

export function GuestSignupModalProvider({ children }) {
  const [open, setOpen] = useState(false)
  /** 'feature' = close only; 'route' = after dismiss navigate to safe guest path */
  const [mode, setMode] = useState('feature')
  const navigate = useNavigate()

  const openGuestSignupModal = useCallback((options) => {
    const nextMode = options?.routeIntercept === true ? 'route' : 'feature'
    setMode(nextMode)
    setOpen(true)
  }, [])

  const closeOnly = useCallback(() => {
    setOpen(false)
  }, [])

  const handleSignUp = useCallback(() => {
    setOpen(false)
    setMode('feature')
    navigate('/auth')
  }, [navigate])

  const handleMaybeLater = useCallback(() => {
    setOpen(false)
    if (mode === 'route') {
      setMode('feature')
      navigate('/read', { replace: true })
    }
  }, [mode, navigate])

  const value = useMemo(() => ({ openGuestSignupModal }), [openGuestSignupModal])

  return (
    <GuestSignupModalContext.Provider value={value}>
      {children}
      <GuestSignupModal
        open={open}
        onClose={handleMaybeLater}
        onSignUp={handleSignUp}
        onMaybeLater={handleMaybeLater}
      />
    </GuestSignupModalContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components -- context + hook pair
export function useGuestSignupModal() {
  const ctx = useContext(GuestSignupModalContext)
  if (!ctx) {
    throw new Error('useGuestSignupModal must be used within GuestSignupModalProvider')
  }
  return ctx
}
