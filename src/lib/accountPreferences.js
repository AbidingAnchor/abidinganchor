import { supabase } from './supabase'
import { userStorageKey } from '../utils/userStorage'

export const APP_VERSION = '1.0.16'

export const RELEASE_NOTES = [
  'Sanctuary layout for Home, Bible reading, Prayer, Fellowship, and Journal.',
  'Account preferences, public-profile visibility, blocked people, and reminders.',
  'Personal data export and account deletion stay on the server, with Stripe cancellation before a monthly account is removed.',
  'Bible, prayer, journal, and the export of your own records stay available on the free account.',
]

export function applyAppearance({ font_scale: fontScale = 1, reduce_motion: reduceMotion = false } = {}) {
  if (typeof document === 'undefined') return
  const scale = Number(fontScale) || 1
  const root = document.documentElement
  root.dataset.fontScale = scale <= 0.95 ? 'small' : scale >= 1.25 ? 'largest' : scale >= 1.1 ? 'large' : 'normal'
  root.dataset.reduceMotion = reduceMotion ? 'true' : 'false'
}

export function writeReaderPreferences(userId, { reading_appearance: appearance, bible_font_size: fontSize }) {
  if (!userId || typeof localStorage === 'undefined') return
  if (appearance) localStorage.setItem(userStorageKey(userId, 'bible-reading-appearance'), appearance)
  if (fontSize) localStorage.setItem(userStorageKey(userId, 'bible-font-size'), String(fontSize))
}

export async function loadAccountPreferences(userId) {
  if (!userId) return null
  const { data, error } = await supabase.from('user_preferences').select('*').eq('user_id', userId).maybeSingle()
  if (error || !data) return null
  applyAppearance(data)
  writeReaderPreferences(userId, data)
  return data
}
