import { useEffect, useState } from 'react'
import i18n from '../../i18n'
import { supabase } from '../../lib/supabase'
import { userStorageKey } from '../../utils/userStorage'
import { applyAppearance, writeReaderPreferences } from '../../lib/accountPreferences'

export const EMPTY_PREFS = {
  font_scale: 1,
  reduce_motion: false,
  reading_appearance: 'auto',
  bible_font_size: 18,
  profile_listed: true,
  reading_reminder_enabled: false,
  reading_reminder_time: '08:00',
  prayer_reminder_enabled: false,
  prayer_reminder_time: '20:00',
}

export const BIBLE_TRANSLATIONS = [
  ['kjv', 'King James Version'],
  ['web', 'World English Bible'],
  ['asv', 'American Standard Version'],
  ['webbe', 'World English Bible, British Edition'],
  ['bbe', 'Bible in Basic English'],
  ['darby', 'Darby'],
  ['dra', 'Douay-Rheims'],
  ['lxxe', 'Brenton Septuagint'],
]

function normalizeFontScale(value) {
  const font = Number(value)
  if (font <= 0.95) return 0.9
  if (font >= 1.25) return 1.3
  if (font >= 1.1) return 1.15
  return 1
}

export function useAccountDraft(userId) {
  const [prefs, setPrefs] = useState(EMPTY_PREFS)
  const [translation, setTranslation] = useState('web')
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)

  useEffect(() => {
    if (!userId) return undefined
    let alive = true
    const savedTranslation = localStorage.getItem(userStorageKey(userId, 'bible-reader-translation'))
    if (savedTranslation) setTranslation(savedTranslation)
    supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle().then(({ data, error: loadError }) => {
      if (!alive) return
      if (loadError) {
        setError(loadError.message)
        setLoaded(false)
        return
      }
      if (data) {
        setPrefs({ ...EMPTY_PREFS, ...data, font_scale: normalizeFontScale(data.font_scale) })
        applyAppearance(data)
      }
      setLoaded(true)
    })
    return () => {
      alive = false
    }
  }, [userId])

  const save = async (next, nextTranslation = translation) => {
    if (!userId || !loaded) return false
    setError('')
    setBusy(true)
    const payload = {
      user_id: userId,
      font_scale: Number(next.font_scale),
      reduce_motion: Boolean(next.reduce_motion),
      reading_appearance: next.reading_appearance,
      bible_font_size: Number(next.bible_font_size),
      profile_listed: Boolean(next.profile_listed),
      reading_reminder_enabled: Boolean(next.reading_reminder_enabled),
      reading_reminder_time: next.reading_reminder_time || '08:00',
      prayer_reminder_enabled: Boolean(next.prayer_reminder_enabled),
      prayer_reminder_time: next.prayer_reminder_time || '20:00',
      updated_at: new Date().toISOString(),
    }
    const { error: saveError } = await supabase.from('user_preferences').upsert(payload)
    setBusy(false)
    if (saveError) {
      setError(saveError.message)
      return false
    }
    setPrefs(next)
    setTranslation(nextTranslation)
    applyAppearance(payload)
    writeReaderPreferences(userId, payload)
    localStorage.setItem(userStorageKey(userId, 'bible-reader-translation'), nextTranslation)
    setStatus(i18n.t('settings.pages.saved'))
    return true
  }

  return {
    prefs,
    setPrefs,
    translation,
    setTranslation,
    status,
    setStatus,
    error,
    setError,
    busy,
    loaded,
    save,
  }
}
