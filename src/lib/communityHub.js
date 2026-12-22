/** Shared community rules. Feeds stay chronological. The database enforces privacy. */

export const DISCUSSION_CATEGORIES = ['scripture', 'reflection', 'question', 'bible_study', 'faith']

export const ENCOURAGEMENTS = ['amen', 'praying', 'encourage']

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i

export function containsPrivateContact(value) {
  return EMAIL_PATTERN.test(String(value || ''))
}

export function passageForDate(date, verses) {
  if (!verses?.length) return null
  const start = Date.UTC(date.getFullYear(), 0, 0)
  const day = Math.floor((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - start) / 86400000)
  const index = ((day - 1) % verses.length + verses.length) % verses.length
  return verses[index]
}

export function byNewest(rows) {
  return [...(rows || [])].sort((a, b) => {
    const time = Date.parse(b.created_at) - Date.parse(a.created_at)
    if (time) return time
    return String(b.subject_id || b.id || '').localeCompare(String(a.subject_id || a.id || ''))
  })
}

export function shareSearch(params) {
  const section = params.get('section') || 'home'
  const allowed = new Set(['home', 'scripture', 'reflection', 'question', 'bible_study', 'faith', 'prayer', 'testimonies', 'groups', 'people', 'saved', 'activity', 'reports'])
  return {
    section: allowed.has(section) ? section : 'home',
    ref: (params.get('ref') || '').slice(0, 80),
    text: (params.get('text') || '').slice(0, 500),
  }
}
