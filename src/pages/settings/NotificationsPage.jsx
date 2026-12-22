import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import {
  cancelPrayerReminder,
  cancelUniversalReminder,
  persistReminderToSupabase,
  requestUniversalNotificationPermission,
  schedulePrayerReminder,
  scheduleUniversalReminder,
  writeReminderLocal,
} from '../../services/universalNotifications'
import { supabase } from '../../lib/supabase'
import { Actions, Card, Field, Notice, Pad, SettingsHeader, SettingsScreen, SwitchRow } from './SettingsChrome'
import { useAccountDraft } from './useAccountDraft'

function reminderMessage(permission, prefs, prayer, t) {
  const parts = []
  if (prefs.reading_reminder_enabled || prefs.prayer_reminder_enabled) {
    if (permission === 'granted') parts.push(t('settings.pages.notifyAllowed'))
    else if (permission === 'denied') parts.push(t('settings.pages.notifyBlocked'))
    else parts.push(t('settings.pages.timesSaved'))
  }
  if (prefs.reading_reminder_enabled) parts.push(t('settings.pages.readingOn'))
  else parts.push(t('settings.pages.readingOff'))
  if (!prefs.prayer_reminder_enabled) parts.push(t('settings.pages.prayerOff'))
  else if (prayer.channel === 'device') parts.push(t('settings.pages.prayerDevice'))
  else if (prayer.scheduled) parts.push(t('settings.pages.prayerBrowser'))
  else parts.push(t('settings.pages.prayerSavedOnly'))
  return parts.join(' ')
}

export default function NotificationsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const draft = useAccountDraft(user?.id)

  const saveReminders = async () => {
    draft.setError('')
    const wantsAlert = draft.prefs.reading_reminder_enabled || draft.prefs.prayer_reminder_enabled
    const permission = wantsAlert
      ? await requestUniversalNotificationPermission({ userGesture: true })
      : 'saved'
    const saved = await draft.save(draft.prefs)
    if (!saved) return
    writeReminderLocal(user.id, {
      enabled: draft.prefs.reading_reminder_enabled,
      time: draft.prefs.reading_reminder_time,
    })
    await persistReminderToSupabase(user.id, {
      enabled: draft.prefs.reading_reminder_enabled,
      time: draft.prefs.reading_reminder_time,
    })
    if (draft.prefs.reading_reminder_enabled) await scheduleUniversalReminder({ time: draft.prefs.reading_reminder_time, userId: user.id })
    else await cancelUniversalReminder()
    let prayer = { scheduled: false, channel: 'saved-only' }
    if (draft.prefs.prayer_reminder_enabled) prayer = await schedulePrayerReminder({ time: draft.prefs.prayer_reminder_time, userId: user.id })
    else await cancelPrayerReminder()
    await supabase.from('profiles').update({
      daily_reminder_enabled: Boolean(draft.prefs.reading_reminder_enabled),
      daily_reminder_time: draft.prefs.reading_reminder_time || '08:00',
    }).eq('id', user.id)
    draft.setStatus(reminderMessage(permission, draft.prefs, prayer, t))
  }

  return (
    <SettingsScreen>
      <SettingsHeader title={t('settings.pages.notificationsTitle')} lede={t('settings.pages.notificationsLede')} />
      <Card>
        <Pad>
          <h2>{t('settings.pages.reminders')}</h2>
        </Pad>
        <SwitchRow
          id="reading-reminder"
          label={t('settings.pages.readingReminder')}
          hint={t('settings.pages.readingReminderHint')}
          checked={draft.prefs.reading_reminder_enabled}
          disabled={!draft.loaded}
          onChange={(value) => draft.setPrefs({ ...draft.prefs, reading_reminder_enabled: value })}
        />
        <Pad>
          <Field label={t('settings.pages.readingTime')}>
            <input type="time" value={draft.prefs.reading_reminder_time} onChange={(event) => draft.setPrefs({ ...draft.prefs, reading_reminder_time: event.target.value })} />
          </Field>
        </Pad>
        <SwitchRow
          id="prayer-reminder"
          label={t('settings.pages.prayerReminder')}
          hint={t('settings.pages.prayerReminderHint')}
          checked={draft.prefs.prayer_reminder_enabled}
          disabled={!draft.loaded}
          onChange={(value) => draft.setPrefs({ ...draft.prefs, prayer_reminder_enabled: value })}
        />
        <Pad>
          <Field label={t('settings.pages.prayerTime')}>
            <input type="time" value={draft.prefs.prayer_reminder_time} onChange={(event) => draft.setPrefs({ ...draft.prefs, prayer_reminder_time: event.target.value })} />
          </Field>
          <Actions>
            <button type="button" className="sx-btn sx-btn-primary" disabled={!draft.loaded || draft.busy} onClick={saveReminders}>{t('settings.pages.saveReminders')}</button>
          </Actions>
          <Notice tone="status">{draft.status}</Notice>
          <Notice tone="error">{draft.error}</Notice>
        </Pad>
      </Card>
      <Card>
        <Pad>
          <h2>{t('settings.pages.community')}</h2>
          <p>{t('settings.pages.communityAlertsSoon')}</p>
        </Pad>
        <SwitchRow id="fellowship-alerts" label={t('settings.pages.fellowship')} hint={t('settings.pages.fellowshipHint')} checked={false} disabled onChange={() => {}} />
        <SwitchRow id="prayer-alerts" label={t('settings.pages.prayer')} hint={t('settings.pages.prayerHint')} checked={false} disabled onChange={() => {}} />
      </Card>
    </SettingsScreen>
  )
}
