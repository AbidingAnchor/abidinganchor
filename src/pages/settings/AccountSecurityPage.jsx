import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { Actions, Card, Field, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

export default function AccountSecurityPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [password, setPassword] = useState({ current: '', next: '', again: '' })
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const changePassword = async () => {
    setError('')
    setStatus('')
    if (password.next.length < 6) {
      setError(t('settings.pages.passwordShort'))
      return
    }
    if (password.next !== password.again) {
      setError(t('settings.pages.passwordMismatch'))
      return
    }
    setBusy(true)
    const signed = await supabase.auth.signInWithPassword({ email: user.email, password: password.current })
    if (signed.error) {
      setBusy(false)
      setError(t('settings.pages.passwordRejected'))
      return
    }
    const updated = await supabase.auth.updateUser({ password: password.next })
    setBusy(false)
    if (updated.error) {
      setError(updated.error.message)
      return
    }
    setPassword({ current: '', next: '', again: '' })
    setStatus(t('settings.pages.passwordUpdated'))
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.accountTitle')} lede={t('settings.pages.accountLede')} />
      <Card>
        <Pad>
          <h2>{t('settings.pages.email')}</h2>
          <p>{user?.email}</p>
          <h2>{t('settings.pages.password')}</h2>
          <Field label={t('settings.pages.currentPassword')}>
            <input type="password" autoComplete="current-password" value={password.current} onChange={(event) => setPassword({ ...password, current: event.target.value })} />
          </Field>
          <Field label={t('settings.pages.newPassword')}>
            <input type="password" autoComplete="new-password" value={password.next} onChange={(event) => setPassword({ ...password, next: event.target.value })} />
          </Field>
          <Field label={t('settings.pages.repeatPassword')}>
            <input type="password" autoComplete="new-password" value={password.again} onChange={(event) => setPassword({ ...password, again: event.target.value })} />
          </Field>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={busy} onClick={changePassword}>{t('settings.pages.updatePassword')}</button>
          </Actions>
          <Notice tone="status">{status}</Notice>
          <Notice tone="error">{error}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
