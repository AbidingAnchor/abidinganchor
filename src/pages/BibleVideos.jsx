import { useCallback, useEffect, useMemo, useState } from 'react'
import '../styles/sanctuary-tools.css'
import { apiFetch } from '../utils/apiFetch'
import { readApiJson } from '../utils/apiJson'

/** Decodes HTML entities in API strings (e.g. &#39; → ', &amp; → &). */
function decodeHtmlEntities(text) {
  if (text == null || text === '') return ''
  if (typeof document === 'undefined') return String(text)
  const el = document.createElement('textarea')
  el.innerHTML = String(text)
  return el.value
}

function shortDescription(text, maxLen = 110) {
  const t = (text || '').replace(/\s+/g, ' ').trim()
  if (t.length <= maxLen) return t
  return `${t.slice(0, maxLen).trim()}…`
}

function YouTubeEmbed({ videoId, title, edgeToEdge }) {
  const src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?rel=0&modestbranding=1`
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        /* 16:9 from width; on narrow screens ensure at least 300px tall */
        paddingBottom: 'max(56.25%, 300px)',
        height: 0,
        overflow: 'hidden',
        borderRadius: edgeToEdge ? 0 : '14px',
        background: '#171419',
        ...(edgeToEdge
          ? {
              borderTop: '1px solid rgba(212, 168, 67, 0.28)',
              borderBottom: '1px solid rgba(212, 168, 67, 0.28)',
              borderLeft: 'none',
              borderRight: 'none',
            }
          : { border: '1px solid rgba(212,168,67,0.25)' }),
      }}
    >
      <iframe
        title={title}
        src={src}
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          border: 'none',
        }}
      />
    </div>
  )
}

function BibleProjectCredit({ onDark = false, style: extraStyle = {} }) {
  return (
    <p
      style={{
        margin: 0,
        fontSize: '11px',
        lineHeight: 1.45,
        color: onDark ? 'rgba(248, 239, 226, 0.82)' : 'var(--sx-muted)',
        letterSpacing: '0.01em',
        ...extraStyle,
      }}
    >
      Videos by BibleProject —{' '}
      <a
        href="https://bibleproject.com"
        target="_blank"
        rel="noopener noreferrer"
        style={{
          color: onDark ? '#e7c48d' : 'var(--sx-gold)',
          textDecoration: 'none',
          borderBottom: onDark ? '1px solid rgba(231, 196, 141, 0.45)' : '1px solid var(--sx-line)',
        }}
      >
        bibleproject.com
      </a>
    </p>
  )
}

export default function BibleVideos() {
  const [videos, setVideos] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [selected, setSelected] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        throw new Error('You are offline. Videos will load when you reconnect.')
      }
      const response = await apiFetch('/api/youtube-bible-project')
      const payload = await readApiJson(response).catch(() => ({}))
      if (response.status === 503) {
        setVideos([])
        return
      }
      if (!response.ok) throw new Error(payload.error || 'Could not load videos')
      setVideos(Array.isArray(payload.videos) ? payload.videos : [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load videos')
      setVideos([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const decodedVideos = useMemo(
    () =>
      videos.map((v) => ({
        ...v,
        title: decodeHtmlEntities(v.title),
        description: decodeHtmlEntities(v.description),
      })),
    [videos],
  )

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return decodedVideos
    return decodedVideos.filter(
      (v) =>
        v.title.toLowerCase().includes(q) || v.description.toLowerCase().includes(q),
    )
  }, [decodedVideos, searchQuery])

  return (
    <div
      style={{
        position: 'relative',
        minHeight: '100vh',
        overflow: 'hidden',
        background: 'transparent',
        color: 'var(--text-primary)',
      }}
    >
      <div className="content-scroll sanctuary-tool sanctuary-videos">
        <header className="sanctuary-tool-hero">
          <img src="/images/sanctuary-tools/bible-videos.webp" alt="" />
          <div className="sanctuary-tool-hero-copy">
            <p className="sanctuary-tool-kicker">BibleProject</p>
            <h1>Bible Videos</h1>
            <p className="sanctuary-tool-lede">Watch the films already published by BibleProject.</p>
          </div>
        </header>
        <div style={{ marginBottom: '16px' }}>
          <input
            id="bible-videos-search"
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by keyword…"
            autoComplete="off"
            aria-label="Search Bible Project videos by keyword"
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '12px 14px',
              borderRadius: '12px',
              border: '1px solid var(--sx-line)',
              background: 'var(--sx-surface)',
              color: 'var(--sx-ivory)',
              fontSize: '15px',
              outline: 'none',
            }}
          />
          <BibleProjectCredit style={{ marginTop: '8px' }} />
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: 'var(--sx-muted)', fontSize: '14px' }}>
            Loading videos…
          </p>
        ) : null}

        {error ? (
          <div
            style={{
              borderRadius: '12px',
              padding: '14px',
              background: 'rgba(180,40,40,0.2)',
              border: '1px solid rgba(255,120,120,0.35)',
              color: '#fecaca',
              fontSize: '14px',
              marginBottom: '12px',
            }}
          >
            {error}
          </div>
        ) : null}

        {!loading && !error && filtered.length === 0 ? (
          <p style={{ textAlign: 'center', color: 'rgba(255,255,255,0.55)', fontSize: '14px' }}>
            {decodedVideos.length === 0 ? 'No videos returned.' : 'No videos match your search.'}
          </p>
        ) : null}

        {filtered.length > 0 ? (
          <div
            style={{ display: 'grid' }}
          className="sanctuary-videos-grid"
          >
            {filtered.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setSelected(v)}
                className="sanctuary-tool-card"
              >
                <div
                  style={{
                    aspectRatio: '16 / 9',
                    width: '100%',
                    background: 'rgba(0,0,0,0.4)',
                    position: 'relative',
                  }}
                >
                  {v.thumbnailUrl ? (
                    <img
                      src={v.thumbnailUrl}
                      alt=""
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                      loading="lazy"
                    />
                  ) : null}
                </div>
                <div style={{ padding: '10px 10px 12px' }}>
                  <h2
                    style={{
                      margin: '0 0 6px 0',
                      fontSize: '13px',
                      fontWeight: 700,
                      color: 'var(--text-primary)',
                      lineHeight: 1.3,
                      display: '-webkit-box',
                      WebkitLineClamp: 3,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {v.title}
                  </h2>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '11px',
                      color: 'var(--sx-muted)',
                      lineHeight: 1.4,
                      display: '-webkit-box',
                      WebkitLineClamp: 4,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}
                  >
                    {shortDescription(v.description)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {selected ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bible-video-modal-title"
          className="sanctuary-video-dialog"
          onClick={() => setSelected(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              boxSizing: 'border-box',
              width: 'min(90vw, 560px)',
              maxWidth: '100%',
              maxHeight: 'min(92vh, calc(100vh - 24px))',
              overflow: 'auto',
              borderRadius: '26px',
              padding: '14px 0 18px',
              border: '1px solid var(--gold-border, rgba(212, 168, 67, 0.42))',
              background: '#28212f',
              boxShadow: 'none',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: '12px',
                marginBottom: '12px',
                padding: '0 16px',
              }}
            >
              <h3
                id="bible-video-modal-title"
                style={{
                  margin: 0,
                  fontSize: '16px',
                  fontWeight: 700,
                  color: 'var(--gold, #D4A843)',
                  lineHeight: 1.35,
                  letterSpacing: '0.01em',
                  textShadow: '0 1px 2px rgba(0,0,0,0.45), 0 0 24px var(--gold-glow, rgba(212, 168, 67, 0.2))',
                }}
              >
                {selected.title}
              </h3>
              <button
                type="button"
                onClick={() => setSelected(null)}
                style={{
                  flexShrink: 0,
                  width: '40px',
                  height: '40px',
                  borderRadius: '14px',
                  border: '1px solid var(--gold-border, rgba(212, 168, 67, 0.45))',
                  background: '#211b20',
                  color: 'var(--gold, #D4A843)',
                  cursor: 'pointer',
                  fontSize: '22px',
                  fontWeight: 300,
                  lineHeight: 1,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.08)',
                }}
                aria-label="Close"
              >
                ×
              </button>
            </div>
            <YouTubeEmbed videoId={selected.id} title={selected.title} edgeToEdge />
            <div style={{ padding: '10px 16px 0' }}>
              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(selected.id)}`}
                target="_blank"
                rel="noopener noreferrer"
                style={{
                  display: 'inline-block',
                  fontSize: '12px',
                  fontWeight: 600,
                  color: 'var(--gold, #D4A843)',
                  textDecoration: 'none',
                  borderBottom: '1px solid rgba(212, 168, 67, 0.45)',
                }}
              >
                Watch on YouTube
              </a>
            </div>
            <BibleProjectCredit onDark style={{ marginTop: '8px', padding: '0 16px' }} />
            <p
              style={{
                margin: '12px 0 0 0',
                padding: '0 16px',
                fontSize: '13px',
                color: 'rgba(255,255,255,0.65)',
                lineHeight: 1.5,
              }}
            >
              {shortDescription(selected.description, 400)}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}
