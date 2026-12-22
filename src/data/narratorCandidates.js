/** Narrators a listener can approve. Each id has a short preview and a full prayer per category. */
export const RECORDED_NARRATOR_ID = 'recorded'

export const NARRATOR_CANDIDATES = [
  {
    id: 'male-grounded',
    nameKey: 'prayer.guided.groundedName',
    detailKey: 'prayer.guided.groundedDetail',
    preview: '/voice-previews/male-grounded.mp3',
  },
  {
    id: 'male-peaceful',
    nameKey: 'prayer.guided.peacefulName',
    detailKey: 'prayer.guided.peacefulDetail',
    preview: '/voice-previews/male-peaceful.mp3',
  },
  {
    id: 'female-comforting',
    nameKey: 'prayer.guided.comfortingName',
    detailKey: 'prayer.guided.comfortingDetail',
    preview: '/voice-previews/female-comforting.mp3',
  },
  {
    id: 'female-serene',
    nameKey: 'prayer.guided.sereneName',
    detailKey: 'prayer.guided.sereneDetail',
    preview: '/voice-previews/female-serene.mp3',
  },
]

export function narratorPrayerUrl(prayer, narratorId) {
  if (!prayer) return ''
  if (!narratorId || narratorId === RECORDED_NARRATOR_ID) return prayer.url
  const known = NARRATOR_CANDIDATES.some((item) => item.id === narratorId)
  if (!known) return prayer.url
  return `/guided-voices/${narratorId}/${prayer.category}.mp3`
}
