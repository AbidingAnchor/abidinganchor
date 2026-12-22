import { useState } from 'react'
import { Check } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { LANGUAGE_STORAGE_KEY } from '../../i18n.js'
import { Card, Notice, SettingsHeader, SettingsScreen } from './SettingsChrome'

const LANGUAGES = [
  ['en', 'English'],
  ['es', 'Español'],
  ['fr', 'Français'],
  ['hi', 'हिन्दी'],
  ['pt', 'Português'],
  ['de', 'Deutsch'],
  ['zh', '简体中文'],
  ['ko', '한국어'],
  ['ru', 'Русский'],
  ['it', 'Italiano'],
  ['tl', 'Tagalog'],
  ['ro', 'Română'],
]

export default function LanguagePage() {
  const { t, i18n } = useTranslation()
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const current = (i18n.resolvedLanguage || i18n.language || 'en').split('-')[0]

  const handleLanguageChange = async (code) => {
    setError('')
    try {
      await i18n.changeLanguage(code)
      localStorage.setItem(LANGUAGE_STORAGE_KEY, code)
      setStatus(t('settings.languageUpdated'))
    } catch (changeError) {
      console.error('Language change error:', changeError)
      setError(t('settings.languageChangeError'))
    }
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.uiLanguage')} lede={t('settings.languagePageLede')} />
      <Card>
        <div className="sx-choice-list">
          {LANGUAGES.map(([code, label]) => (
            <button key={code} type="button" className="sx-choice" aria-pressed={current === code} onClick={() => handleLanguageChange(code)}>
              <span>{label}</span>
              {current === code ? <Check size={18} strokeWidth={1.5} aria-hidden="true" /> : null}
            </button>
          ))}
        </div>
      </Card>
      <Notice tone="status">{status}</Notice>
      <Notice tone="error">{error}</Notice>
    </SettingsScreen>
  )
}
