import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Compass, Feather, Heart, Moon, Pause, Play, Shield, Sparkles, Sunrise, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import SanctuaryBackButton from './SanctuaryBackButton'
import { GUIDED_PRAYERS } from '../data/guidedPrayers'
import { NARRATOR_CANDIDATES, RECORDED_NARRATOR_ID, narratorPrayerUrl } from '../data/narratorCandidates'
import {
  GUIDED_PLAYBACK_RATES,
  narrationVolume,
  playbackRate,
  rememberedNarrator,
  storeNarrationVolume,
  storeNarrator,
  storePlaybackRate,
} from '../lib/guidedVoice'

const GUIDED_ICONS = {
  morning: Sunrise,
  evening: Moon,
  peace: Feather,
  strength: Shield,
  healing: Heart,
  guidance: Compass,
  gratitude: Sparkles,
  family: Users,
}

const RECORDED_PREVIEW_SECONDS = 16

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

function initialNarrator() {
  const id = rememberedNarrator()
  if (id === RECORDED_NARRATOR_ID || NARRATOR_CANDIDATES.some((item) => item.id === id)) return id
  return RECORDED_NARRATOR_ID
}

export default function GuidedPrayersSection() {
  const { t } = useTranslation()
  const [modalPrayer, setModalPrayer] = useState(null)
  const [voiceOpen, setVoiceOpen] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [loading, setLoading] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [voiceLevel, setVoiceLevel] = useState(() => narrationVolume())
  const [rate, setRate] = useState(() => playbackRate())
  const [narrationId, setNarrationId] = useState(initialNarrator)
  const [previewKey, setPreviewKey] = useState('')
  const audioRef = useRef(null)
  const previewRef = useRef(null)
  const mixRef = useRef({ voiceLevel, rate })

  const narratorName = useCallback((id) => {
    if (id === RECORDED_NARRATOR_ID) return t('prayer.guided.currentRecording')
    const candidate = NARRATOR_CANDIDATES.find((item) => item.id === id)
    return candidate ? t(candidate.nameKey) : t('prayer.guided.currentRecording')
  }, [t])

  const stopPreview = useCallback(() => {
    const preview = previewRef.current
    if (preview) {
      preview.onended = null
      preview.ontimeupdate = null
      preview.pause()
      preview.removeAttribute('src')
      preview.load()
    }
    setPreviewKey('')
  }, [])

  const openPlayer = useCallback((prayer) => {
    setModalPrayer(prayer)
  }, [])

  const closePlayer = useCallback(() => {
    stopPreview()
    const el = audioRef.current
    if (el) {
      el.pause()
      el.removeAttribute('src')
      el.load()
    }
    setVoiceOpen(false)
    setModalPrayer(null)
    setPlaying(false)
    setLoading(false)
    setCurrentTime(0)
    setDuration(0)
  }, [stopPreview])

  const goPrev = useCallback(() => {
    if (!modalPrayer || GUIDED_PRAYERS.length === 0) return
    let idx = GUIDED_PRAYERS.findIndex((p) => p.id === modalPrayer.id)
    if (idx < 0) idx = 0
    const prev = GUIDED_PRAYERS[(idx - 1 + GUIDED_PRAYERS.length) % GUIDED_PRAYERS.length]
    stopPreview()
    setModalPrayer(prev)
  }, [modalPrayer, stopPreview])

  const goNext = useCallback(() => {
    if (!modalPrayer || GUIDED_PRAYERS.length === 0) return
    let idx = GUIDED_PRAYERS.findIndex((p) => p.id === modalPrayer.id)
    if (idx < 0) idx = 0
    const next = GUIDED_PRAYERS[(idx + 1) % GUIDED_PRAYERS.length]
    stopPreview()
    setModalPrayer(next)
  }, [modalPrayer, stopPreview])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio) return

    const onTime = () => setCurrentTime(audio.currentTime)
    const onMeta = () => {
      const d = audio.duration
      setDuration(Number.isFinite(d) ? d : 0)
    }
    const onEnded = () => setPlaying(false)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    const onWaiting = () => setLoading(true)
    const onPlaying = () => setLoading(false)
    const onCanPlay = () => setLoading(false)
    const onError = () => setLoading(false)

    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('waiting', onWaiting)
    audio.addEventListener('playing', onPlaying)
    audio.addEventListener('canplay', onCanPlay)
    audio.addEventListener('error', onError)

    return () => {
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('waiting', onWaiting)
      audio.removeEventListener('playing', onPlaying)
      audio.removeEventListener('canplay', onCanPlay)
      audio.removeEventListener('error', onError)
    }
  }, [])

  useEffect(() => {
    const audio = audioRef.current
    if (!audio || !modalPrayer) return

    setLoading(true)
    setCurrentTime(0)
    setDuration(0)
    audio.pause()
    audio.src = narratorPrayerUrl(modalPrayer, narrationId)
    audio.load()

    const onReady = () => {
      setLoading(false)
      const mix = mixRef.current
      audio.volume = mix.voiceLevel
      audio.playbackRate = mix.rate
      audio.play().catch(() => setPlaying(false))
    }
    const onErr = () => setLoading(false)

    audio.addEventListener('canplay', onReady, { once: true })
    audio.addEventListener('error', onErr, { once: true })

    return () => {
      audio.removeEventListener('canplay', onReady)
      audio.removeEventListener('error', onErr)
    }
  }, [modalPrayer, narrationId])

  useEffect(() => {
    if (!modalPrayer) return undefined
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [modalPrayer])

  const applyMix = useCallback((level, nextRate) => {
    const audio = audioRef.current
    const preview = previewRef.current
    if (audio) {
      audio.volume = level
      audio.playbackRate = nextRate
    }
    if (preview && preview.src) {
      preview.volume = level
      preview.playbackRate = nextRate
    }
  }, [])

  const changeVoiceLevel = (value) => {
    mixRef.current = { ...mixRef.current, voiceLevel: value }
    setVoiceLevel(value)
    storeNarrationVolume(value)
    applyMix(value, mixRef.current.rate)
  }

  const changeRate = (value) => {
    mixRef.current = { ...mixRef.current, rate: value }
    setRate(value)
    storePlaybackRate(value)
    applyMix(mixRef.current.voiceLevel, value)
  }

  const playSource = (url) => {
    const audio = audioRef.current
    if (!audio || !url) return
    stopPreview()
    setLoading(true)
    setCurrentTime(0)
    audio.pause()
    audio.src = url
    audio.volume = voiceLevel
    audio.playbackRate = rate
    audio.load()
    const onReady = () => {
      setLoading(false)
      audio.play().catch(() => setPlaying(false))
    }
    audio.addEventListener('canplay', onReady, { once: true })
  }

  const approveNarrator = (id) => {
    storeNarrator(id)
    setVoiceOpen(false)
    if (id === narrationId) {
      playSource(narratorPrayerUrl(modalPrayer, id))
      return
    }
    stopPreview()
    setNarrationId(id)
  }

  const startPreview = (id) => {
    const preview = previewRef.current
    if (!preview || !modalPrayer) return
    audioRef.current?.pause()
    const candidate = NARRATOR_CANDIDATES.find((item) => item.id === id)
    const url = id === RECORDED_NARRATOR_ID ? modalPrayer.url : candidate?.preview
    if (!url) return
    const key = `${id}:voice`
    setPreviewKey(key)
    preview.pause()
    preview.src = url
    preview.volume = mixRef.current.voiceLevel
    preview.playbackRate = mixRef.current.rate
    const cap = id === RECORDED_NARRATOR_ID ? RECORDED_PREVIEW_SECONDS : 0
    preview.ontimeupdate = () => {
      if (cap && preview.currentTime >= cap) stopPreview()
    }
    preview.onended = () => stopPreview()
    preview.play().catch(() => setPreviewKey(''))
  }

  const togglePlayPause = useCallback(() => {
    const audio = audioRef.current
    if (!audio || !modalPrayer) return
    if (playing) {
      audio.pause()
      return
    }
    stopPreview()
    audio.volume = voiceLevel
    audio.playbackRate = rate
    setLoading(true)
    audio.play().catch(() => setLoading(false))
  }, [modalPrayer, playing, voiceLevel, rate, stopPreview])

  const seek = useCallback(
    (e) => {
      const audio = audioRef.current
      if (!audio || !Number.isFinite(duration) || duration <= 0) return
      const v = parseFloat(e.target.value)
      if (!Number.isFinite(v)) return
      audio.currentTime = v
      setCurrentTime(v)
    },
    [duration],
  )

  useEffect(() => {
    if (!modalPrayer) return undefined
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (voiceOpen) {
        stopPreview()
        setVoiceOpen(false)
        return
      }
      closePlayer()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalPrayer, voiceOpen, closePlayer, stopPreview])

  const narrators = [
    {
      id: RECORDED_NARRATOR_ID,
      name: t('prayer.guided.currentRecording'),
      detail: t('prayer.guided.currentDetail'),
    },
    ...NARRATOR_CANDIDATES.map((candidate) => ({
      id: candidate.id,
      name: t(candidate.nameKey),
      detail: t(candidate.detailKey),
    })),
  ]

  return (
    <section className="sanctuary-guided" aria-labelledby="guided-prayers-heading">
      <audio ref={audioRef} preload="metadata" playsInline hidden />
      <audio ref={previewRef} preload="none" playsInline hidden />

      <h2 id="guided-prayers-heading" className="sanctuary-kicker">
        {t('prayer.guided.title')}
      </h2>

      <div className="sanctuary-guided-rail">
        {GUIDED_PRAYERS.map((prayer) => {
          const Icon = GUIDED_ICONS[prayer.category] || Heart
          return (
            <button
              key={prayer.id}
              type="button"
              className="sanctuary-guided-card"
              onClick={() => openPlayer(prayer)}
            >
              <span className="sanctuary-guided-icon"><Icon size={18} aria-hidden="true" /></span>
              <span className="sanctuary-guided-title">{t(prayer.title)}</span>
              <span className="sanctuary-guided-meta">
                {t('prayer.guided.durationMinutes', { count: prayer.duration, n: prayer.duration })}
              </span>
              <span className="sanctuary-guided-play" aria-hidden="true"><Play size={16} /></span>
            </button>
          )
        })}
      </div>

      {modalPrayer && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div className="sanctuary-prayer-scrim" aria-hidden="true" onClick={closePlayer} />
              <div className="sanctuary-prayer-player-layer">
                <div
                  className="sanctuary-prayer-player"
                  role="dialog"
                  aria-modal={voiceOpen ? undefined : true}
                  aria-hidden={voiceOpen ? true : undefined}
                  aria-labelledby="guided-player-title"
                >
                  <div className="sanctuary-prayer-player-top">
                    <SanctuaryBackButton onClick={closePlayer} label={t('prayer.guided.closePlayer')} />
                  </div>

                  <div className="sanctuary-prayer-player-copy">
                    <h2 id="guided-player-title">{t(modalPrayer.title)}</h2>
                    <p>{t(`prayer.guided.${modalPrayer.category}`)}</p>
                  </div>

                  <div className="sanctuary-prayer-player-stage">
                    {modalPrayer.content ? <p>{modalPrayer.content}</p> : null}
                    <button
                      type="button"
                      className="sanctuary-prayer-play"
                      onClick={togglePlayPause}
                      aria-label={playing ? t('prayer.guided.pause') : t('prayer.guided.play')}
                      aria-busy={loading && !playing}
                    >
                      {loading && !playing ? (
                        <span className="inline-block h-7 w-7 rounded-full border-2 border-current border-t-transparent animate-spin" aria-hidden="true" />
                      ) : playing ? (
                        <Pause size={30} aria-hidden="true" />
                      ) : (
                        <Play size={30} aria-hidden="true" />
                      )}
                    </button>
                  </div>

                  <input
                    type="range"
                    className="sanctuary-prayer-progress"
                    min={0}
                    max={duration > 0 ? duration : 1}
                    step={0.1}
                    value={Number.isFinite(currentTime) ? Math.min(currentTime, duration || 1) : 0}
                    onChange={seek}
                    aria-valuemin={0}
                    aria-valuemax={duration}
                    aria-valuenow={currentTime}
                    aria-label={t('prayer.guided.progressAria')}
                  />
                  <div className="sanctuary-prayer-times">
                    <span>{formatTime(currentTime)}</span>
                    <span>{formatTime(duration)}</span>
                  </div>

                  <div className="sanctuary-prayer-mix">
                    <label>
                      {t('prayer.guided.narrationVolume')}
                      <input type="range" min="0" max="1" step="0.05" value={voiceLevel} aria-label={t('prayer.guided.narrationVolume')} onChange={(event) => changeVoiceLevel(Number(event.target.value))} />
                    </label>
                    <div className="sanctuary-prayer-speeds" role="group" aria-label={t('prayer.guided.speed')}>
                      {GUIDED_PLAYBACK_RATES.map((option) => (
                        <button key={option} type="button" aria-pressed={rate === option} onClick={() => changeRate(option)}>{option === 1 ? '1×' : `${option}×`}</button>
                      ))}
                    </div>
                  </div>

                  <button type="button" className="sanctuary-narrator-launch" onClick={() => setVoiceOpen(true)}>
                    <span>{t('prayer.guided.openNarrators')}</span>
                    <strong>{narratorName(narrationId)}</strong>
                  </button>

                  <div className="sanctuary-prayer-player-nav">
                    <button type="button" className="sanctuary-button" onClick={goPrev}>
                      {t('prayer.guided.prev')}
                    </button>
                    <button type="button" className="sanctuary-button" onClick={goNext}>
                      {t('prayer.guided.next')}
                    </button>
                  </div>
                </div>
              </div>
            </>,
            document.body,
          )
        : null}

      {modalPrayer && voiceOpen && typeof document !== 'undefined'
        ? createPortal(
            <div className="sanctuary-narrator-layer" onClick={() => { stopPreview(); setVoiceOpen(false) }}>
              <div
                className="sanctuary-narrator-sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby="narrator-sheet-title"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="sanctuary-narrator-head">
                  <SanctuaryBackButton
                    onClick={() => { stopPreview(); setVoiceOpen(false) }}
                    label={t('prayer.guided.closeNarrators')}
                  />
                  <div>
                    <h2 id="narrator-sheet-title">{t('prayer.guided.narratorTitle')}</h2>
                    <p>{t('prayer.guided.narratorLead')}</p>
                  </div>
                </div>
                <ul className="sanctuary-narrator-list">
                  {narrators.map((narrator) => {
                    const selected = narrationId === narrator.id
                    return (
                      <li key={narrator.id}>
                        <article className={`sanctuary-narrator-card${selected ? ' is-selected' : ''}`} aria-current={selected ? 'true' : undefined}>
                          <div className="sanctuary-narrator-copy">
                            <strong>{narrator.name}</strong>
                            <span>{narrator.detail}</span>
                            {selected ? (
                              <span className="sanctuary-narrator-selected">
                                <Check size={15} aria-hidden="true" />
                                {t('prayer.guided.selected')}
                              </span>
                            ) : null}
                          </div>
                          <div className="sanctuary-narrator-actions">
                            <button
                              type="button"
                              className="sanctuary-button"
                              aria-pressed={previewKey === `${narrator.id}:voice`}
                              onClick={() => startPreview(narrator.id)}
                            >
                              <Play size={16} aria-hidden="true" />
                              {t('prayer.guided.voiceOnly')}
                            </button>
                            <button
                              type="button"
                              className="sanctuary-button sanctuary-button-gold"
                              aria-pressed={selected}
                              onClick={() => approveNarrator(narrator.id)}
                            >
                              {t('prayer.guided.useVoice')}
                            </button>
                          </div>
                        </article>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>,
            document.body,
          )
        : null}
    </section>
  )
}
