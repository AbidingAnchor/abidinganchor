import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import {
  clearManualThemePreference,
  emitThemePreferenceChanged,
  readManualThemePreference,
  readThemePreferenceFromStorage,
  writeManualThemePreference,
  writeThemePreferenceToStorage,
} from '../../utils/themePreferenceStorage'
import { Actions, Card, Field, Notice, Pad, SettingsHeader, SettingsScreen, SwitchRow } from './SettingsChrome'
import { useAccountDraft } from './useAccountDraft'

export default function AppearancePage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const draft = useAccountDraft(user?.id)
  const [themePreference, setThemePreference] = useState('auto')
  const scales = [
    ['0.9', t('settings.pages.sizeSmall')],
    ['1', t('settings.pages.sizeStandard')],
    ['1.15', t('settings.pages.sizeLarge')],
    ['1.3', t('settings.pages.sizeLargest')],
  ]

  useEffect(() => {
    const manualPref = readManualThemePreference()
    const savedPreference = manualPref || readThemePreferenceFromStorage()
    setThemePreference(savedPreference || 'auto')
  }, [])

  const handleThemePreferenceChange = (value) => {
    setThemePreference(value)
    writeThemePreferenceToStorage(value)
    if (value === 'auto') clearManualThemePreference()
    else writeManualThemePreference(value)
    emitThemePreferenceChanged()
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.appearanceTitle')} lede={t('settings.pages.appearanceLede')} />
      <Card>
        <Pad>
          <h2>{t('settings.themePreference')}</h2>
          <div className="sx-segment" role="group" aria-label={t('settings.themePreference')}>
            {[
              ['auto', t('settings.themeAuto')],
              ['day', t('settings.themeDay')],
              ['evening', t('settings.themeEvening')],
              ['night', t('settings.themeNight')],
            ].map(([value, label]) => (
              <button key={value} type="button" aria-pressed={themePreference === value} onClick={() => handleThemePreferenceChange(value)}>
                {label}
              </button>
            ))}
          </div>
        </Pad>
      </Card>
      <Card>
        <Pad>
          <Field label={t('settings.pages.textSize')}>
            <select value={String(draft.prefs.font_scale)} onChange={(event) => draft.setPrefs({ ...draft.prefs, font_scale: Number(event.target.value) })}>
              {scales.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </Field>
        </Pad>
        <SwitchRow
          id="reduce-motion"
          label={t('settings.pages.reduceMotion')}
          hint={t('settings.pages.reduceMotionHint')}
          checked={draft.prefs.reduce_motion}
          disabled={!draft.loaded}
          onChange={(value) => draft.setPrefs({ ...draft.prefs, reduce_motion: value })}
        />
        <Pad>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={!draft.loaded || draft.busy} onClick={() => draft.save(draft.prefs)}>{t('settings.pages.saveAppearance')}</button>
          </Actions>
          <Notice tone="status">{draft.status}</Notice>
          <Notice tone="error">{draft.error}</Notice>
        </Pad>
      </Card>
    </SettingsScreen>
  )
}
