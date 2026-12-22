import { ChevronRight } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import SanctuaryBackButton from '../../components/SanctuaryBackButton'
import '../../styles/sanctuary-account.css'
import '../../styles/sanctuary-settings.css'

export function SettingsScreen({ children, wide = false }) {
  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-account sx-settings">
      <div className={`sx-settings-column${wide ? ' sx-settings-column-wide' : ''}`}>
        {children}
      </div>
    </div>
  )
}

export function SettingsHeader({ title, lede }) {
  const { t } = useTranslation()
  return (
    <header className="sx-settings-top">
      <SanctuaryBackButton to="/settings" className="sx-settings-back" />
      <div>
        <p className="sx-settings-kicker">{t('nav.settings')}</p>
        <h1>{title}</h1>
        {lede ? <p className="sx-settings-lede">{lede}</p> : null}
      </div>
    </header>
  )
}

export function GroupLabel({ children }) {
  return <p className="sx-settings-group-label">{children}</p>
}

export function Card({ children, className = '' }) {
  return <section className={`sx-settings-card${className ? ` ${className}` : ''}`}>{children}</section>
}

export function Pad({ children }) {
  return <div className="sx-card-pad">{children}</div>
}

export function Field({ label, children }) {
  return (
    <label className="sx-field">
      <span>{label}</span>
      {children}
    </label>
  )
}

export function SwitchRow({ id, label, hint, checked, onChange, disabled = false }) {
  return (
    <div className="sx-switch-row">
      <div>
        <p id={`${id}-label`}>{label}</p>
        {hint ? <p id={`${id}-hint`}>{hint}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        id={id}
        className="sx-switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
      >
        <span aria-hidden="true" />
      </button>
    </div>
  )
}

export function SettingsLink({ icon, Icon, label, hint, onClick, to }) {
  const navigate = useNavigate()
  const Glyph = icon || Icon
  const inner = (
    <>
      <span className="sx-settings-link-icon">{Glyph ? <Glyph size={20} strokeWidth={1.5} aria-hidden="true" /> : null}</span>
      <span className="sx-settings-link-copy">
        <strong>{label}</strong>
        {hint ? <small>{hint}</small> : null}
      </span>
      <ChevronRight size={18} strokeWidth={1.5} aria-hidden="true" />
    </>
  )
  if (to) {
    return (
      <button type="button" className="sx-settings-link" onClick={() => navigate(to)}>
        {inner}
      </button>
    )
  }
  return (
    <button type="button" className="sx-settings-link" onClick={onClick}>
      {inner}
    </button>
  )
}

export function Notice({ tone = 'status', children }) {
  if (!children) return null
  return <p className={`sx-notice sx-notice-${tone}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>
}

export function Actions({ children }) {
  return <div className="sx-actions">{children}</div>
}
