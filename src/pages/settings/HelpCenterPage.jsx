import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Card, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

export default function HelpCenterPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  const shareApp = async () => {
    setError('')
    const shareData = {
      title: 'Abiding Anchor',
      text: t('settings.pages.shareText'),
      url: 'https://www.abidinganchor.com',
    }
    try {
      if (navigator.share) {
        await navigator.share(shareData)
        setStatus(t('settings.pages.shareThanks'))
        return
      }
      await navigator.clipboard.writeText(shareData.url)
      setStatus(t('settings.pages.linkCopied'))
    } catch (shareError) {
      if (shareError?.name === 'AbortError') return
      console.error('Share error:', shareError)
      setError(t('settings.pages.shareFailed'))
    }
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.helpTitle')} lede={t('settings.pages.helpLede')} />
      <Card>
        <Pad>
          <h2>Abiding Anchor</h2>
          <p>{t('settings.pages.helpBody')}</p>
          <div className="sx-actions">
            <button type="button" className="sx-btn sx-btn-primary" onClick={shareApp}>{t('settings.pages.shareApp')}</button>
            <button type="button" className="sx-btn sx-btn-ghost" onClick={() => window.open('https://play.google.com/store/apps/details?id=com.abideapp.bible', '_blank', 'noopener,noreferrer')}>
              {t('settings.pages.ratePlay')}
            </button>
            <Link className="sx-btn sx-btn-ghost" to="/settings/feedback">{t('settings.pages.sendFeedback')}</Link>
          </div>
          <Notice tone="status">{status}</Notice>
          <Notice tone="error">{error}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
