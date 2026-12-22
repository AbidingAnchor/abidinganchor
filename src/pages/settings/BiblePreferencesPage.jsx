import { useTranslation } from 'react-i18next'
import OfflineManager from '../../components/OfflineManager'
import { useAuth } from '../../context/AuthContext'
import { Actions, Card, Field, Notice, Pad, SettingsHeader, SettingsScreen } from './SettingsChrome'
import { BIBLE_TRANSLATIONS, useAccountDraft } from './useAccountDraft'

export default function BiblePreferencesPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const draft = useAccountDraft(user?.id)

  const save = () => draft.save(draft.prefs, draft.translation)

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.bibleTitle')} lede={t('settings.pages.bibleLede')} />
      <Card>
        <Pad>
          <Field label={t('settings.pages.translation')}>
            <select value={draft.translation} onChange={(event) => draft.setTranslation(event.target.value)}>
              {BIBLE_TRANSLATIONS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </Field>
          <Field label={t('settings.pages.biblePage')}>
            <select value={draft.prefs.reading_appearance} onChange={(event) => draft.setPrefs({ ...draft.prefs, reading_appearance: event.target.value })}>
              <option value="auto">{t('settings.pages.followTime')}</option>
              <option value="light">{t('settings.pages.lightPage')}</option>
              <option value="dark">{t('settings.pages.darkPage')}</option>
            </select>
          </Field>
          <Field label={t('settings.pages.bibleTextSize')}>
            <input
              type="number"
              min="14"
              max="32"
              value={draft.prefs.bible_font_size}
              onChange={(event) => draft.setPrefs({ ...draft.prefs, bible_font_size: Number(event.target.value) })}
            />
          </Field>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={!draft.loaded || draft.busy} onClick={save}>{t('settings.pages.saveBible')}</button>
          </Actions>
          <Notice tone="status">{draft.status}</Notice>
          <Notice tone="error">{draft.error}</Notice>
        </Pad>
      </Card>
      <Card>
        <Pad>
          <h2>{t('settings.pages.offlineBible')}</h2>
          <p>{t('settings.pages.offlineBibleLede')}</p>
        </Pad>
        <div className="sx-offline">
          <OfflineManager />
        </div>
      </Card>
    </SettingsScreen>
  )
}
