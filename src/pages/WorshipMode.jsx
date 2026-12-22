import { useEffect, useMemo, useState } from 'react'
import { Pause, Play, Repeat, SkipBack, SkipForward, Volume1, Volume2 } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import '../styles/sanctuary-tools.css'
import { INITIAL_WORSHIP_FILE, WORSHIP_CATEGORIES, WORSHIP_TRACKS } from '../data/worshipTracks'
import { getActiveStorageUserId, userStorageKey } from '../utils/userStorage'

export const INITIAL_AUDIO_URL = INITIAL_WORSHIP_FILE
const DEFAULT_WORSHIP_VOLUME = 0.7

function worshipVolumeStorageKey() {
  return userStorageKey(getActiveStorageUserId(), 'worship-volume')
}

/** Single HTMLAudioElement — module scope; persists across route changes and remounts */
export const globalAudio = new Audio()
/** Back-compat alias used elsewhere */
export const globalWorshipAudio = globalAudio

if ('playsInline' in globalAudio) {
  try {
    globalAudio.playsInline = true
  } catch {
    /* ignore */
  }
}
globalAudio.preload = 'metadata'

function defaultIndex() {
  const i = WORSHIP_TRACKS.findIndex((t) => t.file === INITIAL_AUDIO_URL)
  return i >= 0 ? i : 0
}

export function readStoredVolume() {
  try {
    const raw = localStorage.getItem(worshipVolumeStorageKey())
    if (raw == null) return DEFAULT_WORSHIP_VOLUME
    const n = parseFloat(raw)
    if (!Number.isFinite(n)) return DEFAULT_WORSHIP_VOLUME
    return Math.min(1, Math.max(0, n))
  } catch {
    return DEFAULT_WORSHIP_VOLUME
  }
}

function formatAudioError(audio) {
  const err = audio?.error
  if (!err) return 'Could not load this track. The stream may be unavailable.'
  const codes = {
    1: 'Playback aborted',
    2: 'Network error',
    3: 'Decode error',
    4: 'Format not supported or file missing',
  }
  return `${codes[err.code] || 'Error'} (${err.code}): ${err.message || 'unknown'}`
}

function formatPlayError(e) {
  if (e?.name === 'NotAllowedError') {
    return 'Tap Play to start — your browser requires a tap to play audio.'
  }
  return e?.message || 'Playback failed'
}

const defaultIdx = defaultIndex()

let worshipState = {
  currentIndex: defaultIdx,
  volume: readStoredVolume(),
  isPlaying: false,
  isLoading: false,
  audioError: null,
  repeatMode: 'all',
}

const listeners = new Set()
let listenersAttached = false

export function getWorshipState() {
  const track = WORSHIP_TRACKS[worshipState.currentIndex]
  return {
    ...worshipState,
    trackName: track?.name ?? '',
    currentFile: track?.file ?? '',
  }
}

function notify() {
  const snapshot = getWorshipState()
  listeners.forEach((cb) => {
    try {
      cb(snapshot)
    } catch {
      /* ignore subscriber errors */
    }
  })
}

export function subscribeWorshipPlayback(cb) {
  ensureAudioListeners()
  listeners.add(cb)
  cb(getWorshipState())
  return () => {
    listeners.delete(cb)
  }
}

export function useWorshipPlaybackState() {
  const [state, setState] = useState(getWorshipState)
  useEffect(() => subscribeWorshipPlayback(setState), [])
  return state
}

const TRACK_FADE_OUT_MS = 560
const TRACK_FADE_IN_MS = 840
let outputFade = 0
let loadGeneration = 0

function cancelOutputFade() {
  outputFade += 1
}

function fadeOutput(to, ms) {
  const audio = globalAudio
  const token = ++outputFade
  const from = audio.volume
  const start = performance.now()
  return new Promise((resolve) => {
    const step = (now) => {
      if (token !== outputFade) {
        resolve(false)
        return
      }
      const target = to === 'user' ? worshipState.volume : to
      const t = Math.min(1, (now - start) / ms)
      const eased = t * t * (3 - 2 * t)
      audio.volume = from + (target - from) * eased
      if (t < 1) requestAnimationFrame(step)
      else {
        audio.volume = to === 'user' ? worshipState.volume : to
        resolve(true)
      }
    }
    requestAnimationFrame(step)
  })
}

function applySrc(url) {
  const audio = globalAudio
  audio.pause()
  audio.src = url
  audio.load()
}

function ensureInitialSrc() {
  const audio = globalAudio
  const url = WORSHIP_TRACKS[worshipState.currentIndex]?.file
  if (!url) return
  const needsSet = !audio.src || audio.src === '' || !audio.currentSrc
  if (needsSet) {
    audio.src = url
    audio.load()
  }
}

function indexForAudioSource(audio) {
  const src = audio?.currentSrc || audio?.src
  if (!src) return null
  const idx = WORSHIP_TRACKS.findIndex((track) => {
    try {
      return new URL(track.file, window.location.href).href === src
    } catch {
      return src.includes(track.file)
    }
  })
  return idx >= 0 ? idx : null
}

function audioSourceMatchesCurrentTrack(audio, index) {
  const file = WORSHIP_TRACKS[index]?.file
  if (!file || !audio.src) return false
  try {
    const expected = new URL(file, window.location.href).href
    return audio.currentSrc === expected || audio.src === expected
  } catch {
    return audio.src.includes(file)
  }
}

function ensureAudioListeners() {
  if (listenersAttached) return
  listenersAttached = true

  const audio = globalAudio
  ensureInitialSrc()
  audio.volume = worshipState.volume

  audio.addEventListener('play', () => {
    worshipState = { ...worshipState, isPlaying: true, audioError: null }
    notify()
  })
  audio.addEventListener('pause', () => {
    worshipState = { ...worshipState, isPlaying: false }
    notify()
  })
  audio.addEventListener('loadstart', () => {
    worshipState = { ...worshipState, isLoading: true }
    notify()
  })
  audio.addEventListener('canplay', () => {
    worshipState = { ...worshipState, isLoading: false }
    notify()
  })
  audio.addEventListener('playing', () => {
    worshipState = { ...worshipState, isLoading: false }
    notify()
  })
  audio.addEventListener('error', () => {
    worshipState = {
      ...worshipState,
      audioError: formatAudioError(audio),
      isPlaying: false,
      isLoading: false,
    }
    notify()
  })

  audio.addEventListener('ended', () => {
    if (worshipState.repeatMode === 'off') {
      worshipState = { ...worshipState, isPlaying: false, isLoading: false }
      notify()
      return
    }
    const next = worshipState.repeatMode === 'one'
      ? worshipState.currentIndex
      : (worshipState.currentIndex + 1) % WORSHIP_TRACKS.length
    void worshipLoadAndPlay(next)
  })
}

/** Align module state with the real element when returning to Worship Mode */
export function resyncWorshipStateFromAudio() {
  ensureAudioListeners()
  const audio = globalAudio
  const idx = indexForAudioSource(audio) ?? worshipState.currentIndex
  worshipState = {
    ...worshipState,
    currentIndex: idx,
    isPlaying: !audio.paused,
    volume: audio.volume,
  }
  notify()
}

export async function worshipLoadAndPlay(index) {
  ensureAudioListeners()
  const generation = ++loadGeneration
  const url = WORSHIP_TRACKS[index]?.file
  if (!url) return
  const audio = globalAudio
  const sameSource = audioSourceMatchesCurrentTrack(audio, index)
  worshipState = {
    ...worshipState,
    currentIndex: index,
    audioError: null,
    isLoading: true,
  }
  notify()
  const audible = !audio.paused && !audio.ended && audio.currentTime > 0.15 && Boolean(audio.currentSrc)
  if (audible) {
    const faded = await fadeOutput(0, TRACK_FADE_OUT_MS)
    if (!faded || generation !== loadGeneration) return
  } else {
    cancelOutputFade()
  }
  if (generation !== loadGeneration) return
  if (!sameSource || audio.ended) applySrc(url)
  else audio.currentTime = 0
  audio.volume = 0
  try {
    await audio.play()
    if (generation !== loadGeneration) return
    await fadeOutput('user', TRACK_FADE_IN_MS)
  } catch (e) {
    if (generation !== loadGeneration) return
    audio.volume = worshipState.volume
    worshipState = {
      ...worshipState,
      audioError: formatPlayError(e),
      isPlaying: false,
      isLoading: false,
    }
    notify()
  }
}

export function worshipTransportToggle() {
  ensureAudioListeners()
  const audio = globalAudio
  if (!audio.paused) {
    worshipPause()
    return
  }
  const index = worshipState.currentIndex
  if (audioSourceMatchesCurrentTrack(audio, index)) {
    audio.volume = 0
    audio.play().then(() => fadeOutput('user', 420)).catch((e) => {
      worshipState = {
        ...worshipState,
        audioError: formatPlayError(e),
        isPlaying: false,
        isLoading: false,
      }
      notify()
    })
    return
  }
  void worshipLoadAndPlay(index)
}

export function worshipPause() {
  ensureAudioListeners()
  cancelOutputFade()
  globalAudio.pause()
  globalAudio.volume = worshipState.volume
}

export function worshipCycleRepeat() {
  const order = ['off', 'all', 'one']
  const next = order[(order.indexOf(worshipState.repeatMode) + 1) % order.length]
  worshipState = { ...worshipState, repeatMode: next }
  globalAudio.loop = next === 'one'
  notify()
}

export function worshipSetVolume(v) {
  ensureAudioListeners()
  const vol = Math.min(1, Math.max(0, v))
  cancelOutputFade()
  worshipState = { ...worshipState, volume: vol }
  globalAudio.volume = vol
  try {
    localStorage.setItem(worshipVolumeStorageKey(), String(vol))
  } catch {
    /* ignore */
  }
  notify()
}

/** After sign-in / user switch, load volume for the active account’s storage key. */
export function reloadWorshipVolumeForActiveUser() {
  ensureAudioListeners()
  const vol = readStoredVolume()
  worshipState = { ...worshipState, volume: vol }
  globalAudio.volume = vol
  notify()
}

export function worshipPrev() {
  const next = (worshipState.currentIndex - 1 + WORSHIP_TRACKS.length) % WORSHIP_TRACKS.length
  void worshipLoadAndPlay(next)
}

export function worshipNext() {
  const next = (worshipState.currentIndex + 1) % WORSHIP_TRACKS.length
  void worshipLoadAndPlay(next)
}

/** Used when opening the floating player from Home with “start playing” */
export function worshipStartPlaybackFromOverlay() {
  ensureAudioListeners()
  void worshipLoadAndPlay(worshipState.currentIndex)
}

export default function WorshipMode() {
  const { user } = useAuth()
  const tracks = WORSHIP_TRACKS
  const wp = useWorshipPlaybackState()
  const { currentIndex, isPlaying, isLoading, audioError, volume, repeatMode } = wp
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState('all')
  const visibleTracks = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return tracks.filter((track) => {
      const categoryOk = category === 'all' || track.category === category
      const textOk = !needle || `${track.name} ${track.artist || ''} ${track.album || ''}`.toLowerCase().includes(needle)
      return categoryOk && textOk
    })
  }, [tracks, query, category])

  useEffect(() => {
    resyncWorshipStateFromAudio()
  }, [])

  useEffect(() => {
    reloadWorshipVolumeForActiveUser()
  }, [user?.id])

  const handleVolumeInput = (e) => {
    const v = parseFloat(e.target.value)
    if (Number.isFinite(v)) worshipSetVolume(Math.min(1, Math.max(0, v)))
  }

  const handleTransportPlayPause = () => {
    worshipTransportToggle()
  }

  const handlePrev = () => {
    worshipPrev()
  }

  const handleNext = () => {
    worshipNext()
  }

  const handleSelectTrack = (index) => {
    void worshipLoadAndPlay(index)
  }

  const current = tracks[currentIndex] ?? tracks[0]

  return (
    <>
    <div className="content-scroll worship-mode-page sanctuary-worship-page sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/worship.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">Worship</p>
          <h1>{current.name}</h1>
          {isLoading ? <p className="sanctuary-tool-status" role="status">Loading…</p> : null}
          {audioError ? <p className="sanctuary-tool-status" data-kind="error" role="alert">{audioError}</p> : null}
        </div>
      </header>
      <section className="sanctuary-tool-stack">
        <p className="sanctuary-tool-kicker">Playlist</p>
          <input className="sanctuary-worship-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search piano and strings" aria-label="Search music" />
        {WORSHIP_CATEGORIES.length > 1 ? (
          <div className="sanctuary-worship-filters" role="group" aria-label="Music categories">
            {WORSHIP_CATEGORIES.map((item) => (
              <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => setCategory(item.id)}>{item.label}</button>
            ))}
          </div>
        ) : null}
        {visibleTracks.length === 0 ? <p className="sanctuary-tool-status">No tracks match that search.</p> : null}
        {visibleTracks.map((track) => {
          const index = tracks.indexOf(track)
          return (
            <button key={track.file} type="button" className="sanctuary-worship-track" aria-current={index === currentIndex ? 'true' : undefined} onClick={() => handleSelectTrack(index)}>
              <span>{track.name}</span>
              <small>{track.artist}</small>
            </button>
          )
        })}
        {current?.attribution ? <p className="sanctuary-tool-note sanctuary-worship-credit">{current.attribution}</p> : null}
      </section>
    </div>
    <div className="sanctuary-worship-dock">
      <div className="sanctuary-worship-volume">
        <Volume1 size={16} aria-hidden="true" />
        <input type="range" className="worship-volume-slider" min={0} max={1} step={0.01} value={volume} onInput={handleVolumeInput} onChange={handleVolumeInput} aria-label="Volume" />
        <Volume2 size={16} aria-hidden="true" />
      </div>
      <div className="sanctuary-worship-controls" role="toolbar" aria-label="Playback controls">
        <button type="button" onClick={handlePrev} aria-label="Previous track"><SkipBack size={18} /></button>
        <button type="button" data-primary="true" onClick={handleTransportPlayPause} aria-label={isPlaying ? 'Pause' : 'Play'}>{isPlaying ? <Pause size={22} /> : <Play size={22} />}</button>
        <button type="button" onClick={handleNext} aria-label="Next track"><SkipForward size={18} /></button>
        <button type="button" onClick={worshipCycleRepeat} aria-pressed={repeatMode !== 'off'} aria-label={repeatMode === 'one' ? 'Repeat this track' : repeatMode === 'all' ? 'Repeat the list' : 'Repeat off'}>
          <Repeat size={18} />
        </button>
      </div>
    </div>
    </>
  )
}
