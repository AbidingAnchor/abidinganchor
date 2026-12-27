import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import DevotionalReader from '../components/DevotionalReader'
import { devotionalTopics, devotionals } from '../data/devotionals'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import '../styles/sanctuary-tools.css'

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

function writeJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value))
}

function getTodayKey() {
  return new Date().toISOString().slice(0, 10)
}

function getDayOfYear() {
  const now = new Date()
  const start = new Date(now.getFullYear(), 0, 0)
  return Math.floor((now - start) / 86400000)
}

function getYesterdayKey() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return d.toISOString().slice(0, 10)
}

function getTodayDevotional() {
  return devotionals[getDayOfYear() % devotionals.length]
}

export default function Devotional() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const keys = useMemo(
    () => ({
      progress: userStorageKey(user?.id, 'devotional-progress'),
      streak: userStorageKey(user?.id, 'devotional-streak'),
      favorites: userStorageKey(user?.id, 'devotional-favorites'),
    }),
    [user?.id],
  )

  const [activeTopic, setActiveTopic] = useState('All')
  const [selectedId, setSelectedId] = useState(null)
  const [progress, setProgress] = useState({ items: {}, completedDates: [] })
  const [streak, setStreak] = useState({ count: 0, lastDate: null, missedRecently: false })
  const [favorites, setFavorites] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setProgress(readJson(keys.progress, { items: {}, completedDates: [] }))
    setStreak(readJson(keys.streak, { count: 0, lastDate: null, missedRecently: false }))
    setFavorites(readJson(keys.favorites, []))
  }, [keys.progress, keys.streak, keys.favorites])

  const today = getTodayDevotional()
  const nextDay = (devotionals || [])[today.day % (devotionals?.length || 1)]
  const isTodayStarted = !!progress.items?.[today.id]?.startedAt
  const isTodayCompleted = !!progress.items?.[today.id]?.completedAt
  const totalCompleted = progress.completedDates?.length || 0

  const filtered = useMemo(() => {
    if (activeTopic === 'All') return devotionals || []
    return (devotionals || []).filter((d) => d.topic === activeTopic)
  }, [activeTopic])

  const selectedDevotional = selectedId ? (devotionals || []).find((d) => d.id === selectedId) : null
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 220)
    return () => clearTimeout(t)
  }, [])

  const openReader = (devotional) => {
    const next = {
      ...progress,
      items: {
        ...(progress.items || {}),
        [devotional.id]: {
          ...(progress.items?.[devotional.id] || {}),
          startedAt: progress.items?.[devotional.id]?.startedAt || new Date().toISOString(),
          lastReadAt: new Date().toISOString(),
        },
      },
    }
    setProgress(next)
    writeJson(keys.progress, next)
    setSelectedId(devotional.id)
  }

  const toggleFavorite = (id) => {
    const set = new Set(favorites)
    if (set.has(id)) set.delete(id)
    else set.add(id)
    const next = Array.from(set)
    setFavorites(next)
    writeJson(keys.favorites, next)
  }

  const markComplete = (id) => {
    const todayKey = getTodayKey()
    const yesterdayKey = getYesterdayKey()
    const alreadyCompletedToday = streak.lastDate === todayKey
    let nextStreak = { ...streak }

    if (!alreadyCompletedToday) {
      if (!streak.lastDate) {
        nextStreak = { count: 1, lastDate: todayKey, missedRecently: false }
      } else if (streak.lastDate === yesterdayKey) {
        nextStreak = { count: (streak.count || 0) + 1, lastDate: todayKey, missedRecently: false }
      } else {
        nextStreak = { count: 1, lastDate: todayKey, missedRecently: true }
      }
      setStreak(nextStreak)
      writeJson(keys.streak, nextStreak)
    }

    const completedDates = Array.from(new Set([...(progress.completedDates || []), todayKey]))
    const nextProgress = {
      ...progress,
      completedDates,
      items: {
        ...(progress.items || {}),
        [id]: {
          ...(progress.items?.[id] || {}),
          startedAt: progress.items?.[id]?.startedAt || new Date().toISOString(),
          completedAt: progress.items?.[id]?.completedAt || new Date().toISOString(),
          completedDate: progress.items?.[id]?.completedDate || todayKey,
        },
      },
    }
    setProgress(nextProgress)
    writeJson(keys.progress, nextProgress)
  }

  if (selectedDevotional) {
    return (
      <DevotionalReader
        devotional={selectedDevotional}
        isFavorite={favorites.includes(selectedDevotional.id)}
        isCompleted={!!progress.items?.[selectedDevotional.id]?.completedAt}
        onToggleFavorite={() => toggleFavorite(selectedDevotional.id)}
        onComplete={() => markComplete(selectedDevotional.id)}
        onBack={() => setSelectedId(null)}
      />
    )
  }

  return (
    <div className="content-scroll sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/sermons.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">{t('devotional.todayTitle')}</p>
          <h1>{today.title}</h1>
          <p className="sanctuary-tool-note">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
        </div>
      </header>
      <section className="sanctuary-tool-stack">
        <article className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">{today.scripture}</p>
          <p className="sanctuary-tool-lede">"{today.verse}"</p>
          <div className="sanctuary-tool-actions" style={{ marginTop: 12 }}>
            <button type="button" data-primary="true" onClick={() => openReader(today)}>
              {isTodayStarted ? t('devotional.continueReading') : t('devotional.startToday')}
            </button>
            <Link to="/faith-journey">{t('devotional.journey')}</Link>
          </div>
        </article>

        <div className="sanctuary-tool-grid">
          <div className="sanctuary-tool-card">
            <p className="sanctuary-tool-kicker">{t('devotional.streak')}</p>
            <p className={streak.count ? 'streak-shimmer' : ''} style={{ color: 'var(--sx-gold)', fontSize: '1.3rem', fontWeight: 700 }}>🔥 {streak.count || 0}</p>
          </div>
          <div className="sanctuary-tool-card">
            <p className="sanctuary-tool-kicker">{t('devotional.completed')}</p>
            <p style={{ color: 'var(--sx-gold)', fontSize: '1.3rem', fontWeight: 700 }}>{totalCompleted}</p>
          </div>
        </div>

        {streak.missedRecently ? (
          <p className="sanctuary-tool-note">{t('devotional.graceNote')}</p>
        ) : null}

        <div className="sanctuary-tool-chips">
          {devotionalTopics.map((topic) => (
            <button key={topic} type="button" aria-pressed={activeTopic === topic} onClick={() => setActiveTopic(topic)}>
              {topic}
            </button>
          ))}
        </div>

        <div className="sanctuary-tool-grid">
          {filtered.map((d) => (
            <article key={d.id} className="sanctuary-tool-card">
              <p className="sanctuary-tool-kicker">{d.topic}</p>
              <h2>{d.title}</h2>
              <p className="sanctuary-tool-note">{d.scripture}</p>
              <button type="button" style={{ marginTop: 10 }} onClick={() => openReader(d)}>
                {t('devotional.read')}
              </button>
            </article>
          ))}
        </div>

        <article className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">{t('devotional.tomorrow')}</p>
          {isTodayCompleted ? (
            <>
              <p style={{ color: 'var(--sx-gold)' }}>{t('devotional.unlockedPreview')}</p>
              <p>{nextDay.title}</p>
              <p className="sanctuary-tool-note">{nextDay.scripture}</p>
            </>
          ) : (
            <p className="sanctuary-tool-note">{t('devotional.unlockTomorrow')}</p>
          )}
        </article>

        <article className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">{t('devotional.favorites')}</p>
          {loading ? (
            <div className="sanctuary-tool-stack" style={{ marginTop: 8 }}>
              <div className="gold-skeleton" />
              <div className="gold-skeleton" style={{ width: '70%' }} />
            </div>
          ) : favorites.length ? (
            <div className="sanctuary-tool-stack" style={{ marginTop: 8 }}>
              {(devotionals || [])
                .filter((d) => favorites.includes(d.id))
                .slice(0, 8)
                .map((d) => (
                  <button key={d.id} type="button" onClick={() => openReader(d)} style={{ textAlign: 'start' }}>
                    {d.title} <span className="sanctuary-tool-note">- {d.scripture}</span>
                  </button>
                ))}
            </div>
          ) : (
            <p className="sanctuary-tool-note">💛 {t('devotional.nothingSaved')}</p>
          )}
        </article>
      </section>
    </div>
  )
}
