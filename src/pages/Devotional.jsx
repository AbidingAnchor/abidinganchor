import { Link } from 'react-router-dom'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import DevotionalReader from '../components/DevotionalReader'
import { devotionalTopics, devotionals } from '../data/devotionals'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'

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
    <div style={{ position: 'relative', zIndex: 10, minHeight: '100vh', overflow: 'hidden' }}>
      <div className="content-scroll" style={{ padding: '0 16px', paddingTop: '220px', paddingBottom: '110px', maxWidth: '680px', margin: '0 auto', width: '100%' }}>
        <section className="space-y-4">
          <div className="glass-panel rounded-3xl p-5 text-white" style={{ boxShadow: '0 0 24px rgba(212,168,67,0.15)' }}>
            <p className="text-xs uppercase tracking-[0.2em] text-white/80">{t('devotional.todayTitle')}</p>
            <h1 className="mt-2 text-3xl font-bold" style={{ color: '#D4A843' }}>{today.title}</h1>
            <p className="mt-1 text-xs uppercase tracking-[0.14em] text-white/75">{new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}</p>
            <p className="mt-3 text-sm text-white/85">{today.scripture}</p>
            <p className="mt-3 text-sm italic leading-relaxed [font-family:'Lora',serif] text-white/92">
              "{today.verse}"
            </p>
            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => openReader(today)} className="rounded-xl px-4 py-2 text-sm font-semibold text-[#1a1a1a]" style={{ background: '#D4A843' }}>
                {isTodayStarted ? t('devotional.continueReading') : t('devotional.startToday')}
              </button>
              <Link to="/faith-journey" className="rounded-xl border border-white/35 px-4 py-2 text-sm text-white/90">{t('devotional.journey')}</Link>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="glass-panel rounded-xl p-3 text-white">
              <p className="text-xs uppercase tracking-[0.12em] text-white/75">{t('devotional.streak')}</p>
              <p className={`mt-1 text-xl font-bold ${streak.count ? 'streak-shimmer' : ''}`} style={{ color: '#D4A843' }}>🔥 {streak.count || 0}</p>
            </div>
            <div className="glass-panel rounded-xl p-3 text-white">
              <p className="text-xs uppercase tracking-[0.12em] text-white/75">{t('devotional.completed')}</p>
              <p className="mt-1 text-xl font-bold" style={{ color: '#D4A843' }}>{totalCompleted}</p>
            </div>
          </div>

          {streak.missedRecently ? (
            <p className="glass-panel rounded-xl p-3 text-sm text-white/85">
              {t('devotional.graceNote')}
            </p>
          ) : null}

          <div className="flex gap-2 overflow-x-auto pb-1">
            {devotionalTopics.map((topic) => (
              <button
                key={topic}
                type="button"
                onClick={() => setActiveTopic(topic)}
                className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold ${activeTopic === topic ? '' : 'glass-panel'}`}
                style={{
                  borderColor: activeTopic === topic ? 'var(--sx-gold)' : 'var(--sx-line)',
                  color: activeTopic === topic ? 'var(--sx-gold)' : 'var(--sx-ivory)',
                  background: activeTopic === topic ? 'var(--sx-surface-2)' : undefined,
                }}
              >
                {topic}
              </button>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {filtered.map((d) => (
              <article key={d.id} className="glass-panel rounded-2xl p-4 text-white">
                <span className="rounded-full border px-2 py-1 text-[10px] uppercase tracking-[0.1em]" style={{ borderColor: 'var(--sx-line)', color: 'var(--sx-gold)' }}>{d.topic}</span>
                <h2 className="mt-2 text-lg font-semibold">{d.title}</h2>
                <p className="mt-1 text-xs uppercase tracking-[0.14em] text-white/70">{d.scripture}</p>
                <button type="button" onClick={() => openReader(d)} className="mt-3 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#1a1a1a]" style={{ background: '#D4A843' }}>
                  {t('devotional.read')}
                </button>
              </article>
            ))}
          </div>

          <div className="glass-panel rounded-2xl p-4 text-white">
            <p className="text-xs uppercase tracking-[0.14em] text-white/75">{t('devotional.tomorrow')}</p>
            {isTodayCompleted ? (
              <>
                <p className="mt-2 text-sm text-[#D4A843]">{t('devotional.unlockedPreview')}</p>
                <p className="mt-1 font-semibold">{nextDay.title}</p>
                <p className="text-xs text-white/70">{nextDay.scripture}</p>
              </>
            ) : (
              <p className="mt-2 text-sm text-white/85">{t('devotional.unlockTomorrow')}</p>
            )}
          </div>

          <div className="glass-panel rounded-2xl p-4 text-white">
            <p className="text-sm font-semibold" style={{ color: '#D4A843' }}>{t('devotional.favorites')}</p>
            {loading ? (
              <div className="mt-2 space-y-2">
                <div className="gold-skeleton" />
                <div className="gold-skeleton" style={{ width: '70%' }} />
              </div>
            ) : favorites.length ? (
              <div className="mt-2 grid gap-2">
                {(devotionals || [])
                  .filter((d) => favorites.includes(d.id))
                  .slice(0, 8)
                  .map((d) => (
                    <button key={d.id} type="button" onClick={() => openReader(d)} className="glass-panel rounded-xl p-3 text-left text-sm text-white/90">
                      {d.title} <span className="text-white/65">- {d.scripture}</span>
                    </button>
                  ))}
              </div>
            ) : (
              <p className="mt-2 text-sm text-white/75">💛 {t('devotional.nothingSaved')}</p>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
