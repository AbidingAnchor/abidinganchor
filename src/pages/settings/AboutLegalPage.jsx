import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { APP_VERSION } from '../../lib/accountPreferences'
import { Card, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'

export default function AboutLegalPage() {
  const { t } = useTranslation()
  const notes = [
    t('settings.pages.note1'),
    t('settings.pages.note2'),
    t('settings.pages.note3'),
    t('settings.pages.note4'),
  ]
  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.aboutTitle')} lede={`Abiding Anchor ${APP_VERSION}`} />
      <Card>
        <Pad>
          <h2>{t('settings.pages.whatsIncluded')}</h2>
          <ul className="sx-release-list">
            {notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </Pad>
      </Card>
      <Card>
        <Link className="sx-settings-link" to="/about"><span className="sx-settings-link-copy"><strong>{t('settings.pages.about')}</strong><small>{t('settings.pages.aboutHint')}</small></span></Link>
        <Link className="sx-settings-link" to="/privacy"><span className="sx-settings-link-copy"><strong>{t('settings.pages.privacyPolicy')}</strong></span></Link>
        <Link className="sx-settings-link" to="/terms"><span className="sx-settings-link-copy"><strong>{t('settings.pages.terms')}</strong></span></Link>
        <Link className="sx-settings-link" to="/legal"><span className="sx-settings-link-copy"><strong>{t('settings.pages.legal')}</strong></span></Link>
      </Card>
    </SettingsScreen>
  )
}
