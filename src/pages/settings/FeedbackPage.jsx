import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { supabase } from '../../lib/supabase'
import { Actions, Card, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

const FEEDBACK_MAX_LEN = 500

export default function FeedbackPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [kind, setKind] = useState('suggestion')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const feedbackTypes = [
    ['bug', t('settings.pages.bug')],
    ['suggestion', t('settings.pages.suggestion')],
    ['praise', t('settings.pages.praise')],
    ['other', t('settings.pages.other')],
  ]

  const submitFeedback = async () => {
    const trimmed = message.trim()
    if (!trimmed || !user?.id) return
    setError('')
    setStatus('')
    setBusy(true)
    try {
      const { error: insertError } = await supabase.from('feedback_messages').insert({
        user_id: user.id,
        kind,
        message: trimmed.slice(0, FEEDBACK_MAX_LEN),
      })
      if (insertError) throw insertError
      setMessage('')
      setStatus(t('settings.pages.feedbackSaved'))
    } catch (submitError) {
      console.error('Feedback submit failed:', submitError)
      setError(t('settings.pages.feedbackFailed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.feedbackTitle')} lede={t('settings.pages.feedbackLede')} />
      <Card>
        <Pad>
          <div className="sx-feedback-types" role="group" aria-label={t('settings.pages.feedbackType')}>
            {feedbackTypes.map(([id, label]) => (
              <button key={id} type="button" aria-pressed={kind === id} onClick={() => setKind(id)}>{label}</button>
            ))}
          </div>
          <label className="sx-field">
            <span>{t('settings.pages.message')}</span>
            <textarea
              value={message}
              rows={6}
              maxLength={FEEDBACK_MAX_LEN}
              placeholder={t('settings.pages.feedbackPlaceholder')}
              onChange={(event) => setMessage(event.target.value.slice(0, FEEDBACK_MAX_LEN))}
            />
          </label>
          <p className="sx-count">{message.length}/{FEEDBACK_MAX_LEN}</p>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={busy || !message.trim()} onClick={submitFeedback}>
              {busy ? t('settings.pages.sending') : t('settings.pages.submit')}
            </button>
          </Actions>
          <Notice tone="status">{status}</Notice>
          <Notice tone="error">{error}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
