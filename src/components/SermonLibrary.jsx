import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import SanctuaryBackButton from './SanctuaryBackButton'
import {
  TONY_EVANS_SERMONS,
  sermonCollections,
  sermonTopics,
} from '../data/tonyEvansSermons'
import '../styles/sanctuary-sermons.css'

const IFRAME_API = 'https://www.youtube.com/iframe_api'
const PLAYER_ALLOW = 'accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share'

function loadYoutubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT)
  return new Promise((resolve, reject) => {
    const previous = window.onYouTubeIframeAPIReady
    window.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT)
    }
    const existing = document.querySelector(`script[src="${IFRAME_API}"]`)
    if (existing) {
      existing.addEventListener('error', () => reject(new Error('youtube-api')), { once: true })
      return
    }
    const script = document.createElement('script')
    script.src = IFRAME_API
    script.async = true
    script.onerror = () => reject(new Error('youtube-api'))
    document.body.appendChild(script)
  })
}

function playbackProblem(code) {
  if (!navigator.onLine) return 'offline'
  if (code === 100 || code === 101 || code === 150) return 'unavailable'
  return 'failed'
}

function playerOrigin() {
  const origin = window.location.origin
  return origin && origin !== 'null' ? origin : undefined
}

function fitSermonPlayer(player, frame) {
  if (!frame) return
  const iframe = player?.getIframe?.() || frame.querySelector('iframe')
  if (iframe) {
    iframe.setAttribute('allow', PLAYER_ALLOW)
    iframe.setAttribute('allowfullscreen', '')
    iframe.setAttribute('webkitallowfullscreen', '')
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin')
    iframe.setAttribute('title', iframe.getAttribute('title') || 'YouTube sermon player')
    iframe.style.position = 'absolute'
    iframe.style.inset = '0'
    iframe.style.width = '100%'
    iframe.style.height = '100%'
    iframe.style.border = '0'
  }
  if (!player?.setSize) return
  const width = Math.max(1, Math.round(frame.clientWidth))
  const height = Math.max(1, Math.round(frame.clientHeight))
  const last = frame.dataset.playerSize
  const next = `${width}x${height}`
  if (last === next) return
  frame.dataset.playerSize = next
  try {
    player.setSize(width, height)
  } catch {
    /* The iframe may already be gone. */
  }
  if (iframe) {
    iframe.style.width = '100%'
    iframe.style.height = '100%'
  }
}

function clearSermonMount(mount) {
  if (!mount) return
  mount.replaceChildren()
}

function SermonPlayer({ sermon, onClose }) {
  const { t } = useTranslation()
  const mountRef = useRef(null)
  const frameRef = useRef(null)
  const playerRef = useRef(null)
  const [attempt, setAttempt] = useState(0)
  const [phase, setPhase] = useState(() => (navigator.onLine ? 'loading' : 'offline'))

  useEffect(() => {
    const onOffline = () => setPhase('offline')
    const onOnline = () => {
      if (playerRef.current) {
        setPhase('ready')
        return
      }
      setPhase('loading')
      setAttempt((value) => value + 1)
    }
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  useEffect(() => {
    if (!navigator.onLine) return undefined
    let cancelled = false
    const timeout = window.setTimeout(() => {
      if (!cancelled) {
        setPhase((current) => (current === 'loading' ? 'failed' : current))
      }
    }, 12000)

    loadYoutubeApi()
      .then(() => {
        if (cancelled || !mountRef.current || !window.YT?.Player) return
        const origin = playerOrigin()
        const frame = frameRef.current
        clearSermonMount(mountRef.current)
        const host = document.createElement('div')
        host.className = 'sanctuary-sermons-stage'
        mountRef.current.appendChild(host)
        playerRef.current = new window.YT.Player(host, {
          videoId: sermon.id,
          width: frame?.clientWidth || '100%',
          height: frame?.clientHeight || '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            fs: 1,
            ...(origin ? { origin } : {}),
          },
          events: {
            onReady: (event) => {
              if (cancelled) return
              fitSermonPlayer(event?.target || playerRef.current, frameRef.current)
              setPhase('ready')
            },
            onError: (event) => {
              if (cancelled) return
              console.warn('YouTube sermon player error', {
                videoId: sermon.id,
                code: event?.data ?? null,
                origin: window.location.origin,
              })
              setPhase(playbackProblem(event?.data))
            },
          },
        })
        fitSermonPlayer(playerRef.current, frameRef.current)
      })
      .catch((error) => {
        console.warn('YouTube sermon player failed to start', {
          videoId: sermon.id,
          origin: window.location.origin,
          error: error?.message || String(error),
        })
        if (!cancelled) {
          setPhase(navigator.onLine ? 'failed' : 'offline')
        }
      })

    const frame = frameRef.current
    const resize = () => fitSermonPlayer(playerRef.current, frameRef.current)
    const observer = typeof ResizeObserver === 'function' && frame
      ? new ResizeObserver(resize)
      : null
    observer?.observe(frame)
    window.addEventListener('resize', resize)

    return () => {
      cancelled = true
      window.clearTimeout(timeout)
      observer?.disconnect()
      window.removeEventListener('resize', resize)
      try {
        playerRef.current?.destroy?.()
      } catch {
        /* The player node may already be gone. */
      }
      playerRef.current = null
      clearSermonMount(mountRef.current)
      if (frameRef.current) delete frameRef.current.dataset.playerSize
    }
  }, [sermon.id, attempt])

  return (
    <section className="sanctuary-sermons-player sanctuary-sermon-player" aria-labelledby="sermon-player-title">
      <SanctuaryBackButton onClick={onClose} label={t('sermons.back')} />
      <div className="sanctuary-sermons-frame" ref={frameRef}>
        <div ref={mountRef} className="sanctuary-sermons-mount" />
        {phase === 'loading' ? (
          <div className="sanctuary-sermons-poster sx-sermon-hold" role="status" aria-live="polite" aria-label={t('sermons.loading')}>
            <img src={sermon.thumbnailUrl} alt="" />
            <span className="sanctuary-sermons-loading">
              <span className="sanctuary-sermons-spinner" aria-hidden="true" />
              {t('sermons.loading')}
            </span>
          </div>
        ) : null}
        {phase === 'offline' || phase === 'unavailable' || phase === 'failed' ? (
          <div className="sanctuary-sermons-error" role="alert">
            <p>{t(`sermons.${phase}Title`)}</p>
            <p>{t(`sermons.${phase}Body`)}</p>
            <button type="button" onClick={() => { setPhase(navigator.onLine ? 'loading' : 'offline'); setAttempt((value) => value + 1) }}>
              {t('sermons.retry')}
            </button>
            <a href={sermon.watchUrl} target="_blank" rel="noopener noreferrer">
              {t('sermons.watchOnYouTube')}
            </a>
          </div>
        ) : null}
      </div>
      <h1 id="sermon-player-title">{sermon.title}</h1>
      <cite>
        {sermon.speaker} · {sermon.ministry} ·{' '}
        <a href={sermon.channelUrl} target="_blank" rel="noreferrer">{sermon.channel}</a>
        {' · '}{sermon.provider}
      </cite>
      <p className="sanctuary-sermons-note">{t('sermons.attribution')}</p>
      <p className="sanctuary-sermons-note">
        {t('sermons.privacy')}{' '}
        <a href="https://www.youtube.com/t/terms" target="_blank" rel="noreferrer">YouTube Terms</a>
        {' · '}
        <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>
        {' · '}
        <a href="/privacy">Privacy Policy</a>
      </p>
    </section>
  )
}

function SermonCard({ sermon, onOpen }) {
  return (
    <button type="button" className="sanctuary-sermon-card" onClick={() => onOpen(sermon)}>
      <img src={sermon.thumbnailUrl} alt="" />
      <div>
        <h3>{sermon.title}</h3>
        <p>{sermon.speaker}</p>
        <p>{sermon.ministry} · {sermon.channel}</p>
      </div>
    </button>
  )
}

export default function SermonLibrary() {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')
  const [topic, setTopic] = useState('all')
  const [selected, setSelected] = useState(null)
  const topics = useMemo(() => sermonTopics(), [])

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase()
    return TONY_EVANS_SERMONS.filter((sermon) => {
      const topicMatch = topic === 'all' || sermon.topics.includes(topic)
      if (!topicMatch) return false
      if (!needle) return true
      return [sermon.title, sermon.speaker, sermon.ministry, sermon.channel, sermon.collection, ...sermon.topics]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(needle)
    })
  }, [query, topic])

  const featured = visible.filter((sermon) => sermon.featured)
  const collections = sermonCollections()
    .map((name) => ({ name, sermons: visible.filter((sermon) => sermon.collection === name) }))
    .filter((group) => group.sermons.length > 0)

  return (
    <main className="content-scroll sanctuary-sermons">
      {selected ? (
        <SermonPlayer sermon={selected} onClose={() => setSelected(null)} />
      ) : (
        <>
          <section className="sanctuary-sermons-hero" aria-labelledby="sermon-library-title">
            <img
              src={`${import.meta.env.BASE_URL}images/sanctuary-sermons.webp`}
              alt=""
              fetchPriority="high"
              width="1600"
              height="900"
            />
            <div className="sanctuary-sermons-hero-copy">
              <p className="sanctuary-hero-kicker">{t('sermons.kicker')}</p>
              <h1 id="sermon-library-title">{t('sermons.heading')}</h1>
              <p>{t('sermons.lede')}</p>
            </div>
          </section>
          <div className="sanctuary-sermons-body">
            <form className="sanctuary-sermons-search" onSubmit={(event) => event.preventDefault()} role="search">
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t('sermons.search')}
                aria-label={t('sermons.search')}
              />
            </form>
            <div className="sanctuary-sermons-topics" role="group" aria-label={t('sermons.allTopics')}>
              <button type="button" aria-pressed={topic === 'all'} onClick={() => setTopic('all')}>
                {t('sermons.allTopics')}
              </button>
              {topics.map((name) => (
                <button key={name} type="button" aria-pressed={topic === name} onClick={() => setTopic(name)}>
                  {name}
                </button>
              ))}
            </div>
            {featured.length > 0 ? (
              <section className="sanctuary-sermons-block" aria-labelledby="sermon-featured">
                <h2 id="sermon-featured">{t('sermons.featured')}</h2>
                <div className="sanctuary-sermons-grid">
                  {featured.map((sermon) => (
                    <SermonCard key={sermon.id} sermon={sermon} onOpen={setSelected} />
                  ))}
                </div>
              </section>
            ) : null}
            {collections.map((group) => (
              <section key={group.name} className="sanctuary-sermons-block" aria-labelledby={`sermon-${group.name}`}>
                <h2 id={`sermon-${group.name}`}>{group.name}</h2>
                <div className="sanctuary-sermons-grid">
                  {group.sermons.map((sermon) => (
                    <SermonCard key={sermon.id} sermon={sermon} onOpen={setSelected} />
                  ))}
                </div>
              </section>
            ))}
            {visible.length === 0 ? (
              <p className="sanctuary-sermons-note" role="status">{t('sermons.empty')}</p>
            ) : (
              <>
                <p className="sanctuary-sermons-note">{t('sermons.attribution')} {t('sermons.free')}</p>
                <p className="sanctuary-sermons-note">{t('sermons.privacy')}</p>
              </>
            )}
          </div>
        </>
      )}
    </main>
  )
}
