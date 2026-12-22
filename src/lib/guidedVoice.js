const VOLUME_KEY = 'abidinganchor-guided-narration-volume'
const RATE_KEY = 'abidinganchor-guided-playback-rate'
const MUSIC_KEY = 'abidinganchor-guided-music-volume'
const PREVIEW_KEY = 'abidinganchor-guided-preview-voice'
const NARRATOR_KEY = 'abidinganchor-guided-narrator'

export const GUIDED_PLAYBACK_RATES = [0.75, 0.85, 1, 1.15]

const SAMPLE_PARTS = [
  'Father, we come to You in quiet trust.',
  'Give us peace for this moment.',
  'Amen.',
]

export function readStoredNumber(key, fallback) {
  const raw = localStorage.getItem(key)
  if (raw == null || raw === '') return fallback
  const value = Number(raw)
  return Number.isFinite(value) ? value : fallback
}

export function narrationVolume() {
  return Math.min(1, Math.max(0, readStoredNumber(VOLUME_KEY, 1)))
}

export function playbackRate() {
  const rate = readStoredNumber(RATE_KEY, 1)
  return GUIDED_PLAYBACK_RATES.includes(rate) ? rate : 1
}

export function musicVolume() {
  return Math.min(1, Math.max(0, readStoredNumber(MUSIC_KEY, 0)))
}

export function rememberedVoiceUri() {
  return localStorage.getItem(PREVIEW_KEY) || ''
}

export function storeNarrationVolume(value) {
  localStorage.setItem(VOLUME_KEY, String(value))
}

export function storePlaybackRate(value) {
  localStorage.setItem(RATE_KEY, String(value))
}

export function storeMusicVolume(value) {
  localStorage.setItem(MUSIC_KEY, String(value))
}

export function rememberedNarrator() {
  const id = localStorage.getItem(NARRATOR_KEY) || 'recorded'
  return id
}

export function storeNarrator(id) {
  if (id) localStorage.setItem(NARRATOR_KEY, id)
}

export function rememberVoice(uri) {
  if (uri) localStorage.setItem(PREVIEW_KEY, uri)
  else localStorage.removeItem(PREVIEW_KEY)
}

export function voiceGroup(voice) {
  const label = `${voice.name} ${voice.voiceURI}`.toLowerCase()
  if (/female|woman|\bzira\b|\bsamantha\b|\bsusan\b|\bvicki\b|\bfiona\b|\bvictoria\b|\bkaren\b|\bmoira\b|\btessa\b|\bveena\b/.test(label)) return 'female'
  if (/male|man|\bdavid\b|\bmark\b|\balex\b|\bdaniel\b|\bfred\b|\brishi\b/.test(label)) return 'male'
  return 'other'
}

export function listDeviceVoices() {
  if (typeof speechSynthesis === 'undefined') return []
  return speechSynthesis.getVoices()
    .filter((voice) => voice.lang?.toLowerCase().startsWith('en'))
    .sort((a, b) => a.name.localeCompare(b.name))
}

export function speakVoicePreview(voice, onEnd) {
  if (typeof speechSynthesis === 'undefined' || !voice) {
    onEnd?.()
    return
  }
  speechSynthesis.cancel()
  let index = 0
  const speakNext = () => {
    const text = SAMPLE_PARTS[index]
    if (!text) {
      onEnd?.()
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.voice = voice
    utterance.lang = voice.lang || 'en-US'
    utterance.rate = 0.85
    utterance.pitch = 1
    utterance.onend = () => {
      index += 1
      window.setTimeout(speakNext, 420)
    }
    utterance.onerror = () => onEnd?.()
    speechSynthesis.speak(utterance)
  }
  speakNext()
}

export function stopVoicePreview() {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel()
}
