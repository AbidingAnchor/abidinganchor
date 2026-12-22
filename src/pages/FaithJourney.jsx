import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import BibleTrivia from '../components/BibleTrivia'
import VerseFlashcards from '../components/VerseFlashcards'
import Achievements from '../components/Achievements'
import { bibleBooks } from '../data/bibleBooks'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { userStorageKey } from '../utils/userStorage'
import { getShortDayName, useStreakTracker, WEEK_DAY_SHORT } from '../hooks/useStreakTracker'
import { getJournalWeekActiveDayShortNames, isStudyStudioRecord, journalPreview } from '../utils/journal'
import '../styles/sanctuary-journey.css'


function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key)
    return raw ? JSON.parse(raw) : fallback
  } catch {
    return fallback
  }
}

const DAY_LETTER_KEY = {
  Mon: 'faithJourney.dayLetterMon',
  Tue: 'faithJourney.dayLetterTue',
  Wed: 'faithJourney.dayLetterWed',
  Thu: 'faithJourney.dayLetterThu',
  Fri: 'faithJourney.dayLetterFri',
  Sat: 'faithJourney.dayLetterSat',
  Sun: 'faithJourney.dayLetterSun',
}

const ACTIVITY_ART = {
  trivia: 'images/sanctuary-journey-trivia.webp',
  flashcards: 'images/sanctuary-journey-cards.webp',
  achievements: 'images/sanctuary-journey-marks.webp',
}

function WalkGroup({ title, empty, children }) {
  const items = Array.isArray(children) ? children.filter(Boolean) : (children ? [children] : [])
  return (
    <section>
      <h2>{title}</h2>
      {items.length ? items : <p>{empty}</p>}
    </section>
  )
}

function ActivityCard({ art, title, subtitle, onStart }) {
  return (
    <button type="button" className="sanctuary-journey-activity" onClick={onStart}>
      <span className="sanctuary-journey-activity-art">
        <img src={`${import.meta.env.BASE_URL}${art}`} alt="" />
      </span>
      <span className="sanctuary-journey-activity-copy">
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </span>
    </button>
  )
}

export default function FaithJourney() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [view, setView] = useState('hub')
  const [walk, setWalk] = useState({ reading: null, memorized: [], journal: [], prayers: [], answered: [] })
  const { user, profile } = useAuth()
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({ versesRead: 0, streak: 0, badges: 0 })
  const [answeredPrayersCount, setAnsweredPrayersCount] = useState(null)
  const [journalWeekDays, setJournalWeekDays] = useState([])
  const { activeDays: presenceDays } = useStreakTracker(user?.id)
  const todayName = getShortDayName()

  useEffect(() => {
    if (!user?.id) {
      setJournalWeekDays([])
      return
    }
    let cancelled = false
    getJournalWeekActiveDayShortNames(user.id).then((days) => {
      if (!cancelled) setJournalWeekDays(Array.isArray(days) ? days : [])
    }).catch(() => {
      if (!cancelled) setJournalWeekDays([])
    })
    return () => {
      cancelled = true
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) {
      setLoading(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('reading_streak, verses_read, lessons_completed')
          .eq('id', user.id)
          .single()
        if (error) throw error
        if (cancelled) return
        setStats({
          versesRead: Number(data?.verses_read) || 0,
          streak: Number(data?.reading_streak) || 0,
          badges: Number(data?.lessons_completed) || 0
        })
      } catch {
        const verseProgress = readJson(userStorageKey(user.id, 'verse-progress'), {})
        const memorized = Object.values(verseProgress).filter((p) => p?.memorized).length
        const triviaStreak = readJson(userStorageKey(user.id, 'trivia-streak'), { count: 0 }).count || 0
        const achievements = readJson(userStorageKey(user.id, 'achievements'), {})
        const badges = Object.values(achievements).filter((a) => a?.unlockedAt).length
        if (!cancelled) {
          setStats({
            versesRead: memorized,
            streak: profile?.reading_streak || triviaStreak,
            badges: badges
          })
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id, profile?.reading_streak])

  useEffect(() => {
    if (!user?.id) {
      setAnsweredPrayersCount(0)
      return
    }
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase
        .from('personal_prayers')
        .select('answered')
        .eq('user_id', user.id)
      if (cancelled) return
      if (error) {
        setAnsweredPrayersCount(0)
        return
      }
      setAnsweredPrayersCount((data || []).filter((row) => row.answered).length)
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    ;(async () => {
      const progress = readJson(userStorageKey(user.id, 'verse-progress'), {})
      const memorized = Object.entries(progress)
        .filter(([, value]) => value?.memorized)
        .map(([id, value]) => value.reference || value.ref || id)
        .slice(0, 8)
      const storedBook = localStorage.getItem(userStorageKey(user.id, 'bible-book-index'))
      const storedChapter = localStorage.getItem(userStorageKey(user.id, 'bible-chapter'))
      const book = storedBook == null ? null : bibleBooks[Number(storedBook)]
      const chapter = Number(storedChapter)
      const reading = book && chapter > 0 ? `${book.name} ${chapter}` : null
      const [journalResult, prayerResult] = await Promise.all([
        supabase.from('journal_entries').select('id, content, verse, verse_reference, entry_type, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20),
        supabase.from('personal_prayers').select('id, prayer_text, answered, created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(8),
      ])
      if (cancelled) return
      const prayers = prayerResult.error ? [] : (prayerResult.data || [])
      setWalk({
        reading,
        memorized,
        journal: journalResult.error ? [] : (journalResult.data || []).filter((row) => !isStudyStudioRecord(row)).slice(0, 5),
        prayers: prayers.filter((row) => !row.answered),
        answered: prayers.filter((row) => row.answered),
      })
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  const activeDayNames = useMemo(
    () => new Set([...presenceDays, ...journalWeekDays]),
    [presenceDays, journalWeekDays],
  )
  const streakCount = loading ? 0 : stats.streak

  return (
    <main className="content-scroll sanctuary-journey">
      {view === 'hub' ? (
        <>
          <section className="sanctuary-journey-hero" aria-labelledby="sanctuary-journey-title">
            <img
              src={`${import.meta.env.BASE_URL}images/sanctuary-journey.webp`}
              alt=""
              fetchPriority="high"
              width="1600"
              height="900"
            />
            <div className="sanctuary-journey-hero-copy">
              <p className="sanctuary-hero-kicker">{t('faithJourney.walkKicker', { defaultValue: 'A quiet record' })}</p>
              <h1 id="sanctuary-journey-title">{t('faithJourney.walkTitle', { defaultValue: 'My Walk with Christ' })}</h1>
              <p>{t('faithJourney.walkLede', { defaultValue: 'A private record of what you have read, remembered, written, and prayed.' })}</p>
            </div>
          </section>
          <div className="sanctuary-journey-body">
            <div className="sanctuary-journey-week">
              <div>
                <strong>{loading ? '—' : streakCount}</strong>
                <p>{loading ? t('faithJourney.streakLoading') : streakCount === 0 ? t('faithJourney.streakSubZero') : t('faithJourney.streakSubActive')}</p>
              </div>
              <div className="sanctuary-journey-dots" aria-label={t('faithJourney.streakSubActive')}>
                {WEEK_DAY_SHORT.map((day) => (
                  <i key={day} data-filled={activeDayNames.has(day) || undefined} data-today={day === todayName || undefined}>{t(DAY_LETTER_KEY[day])}</i>
                ))}
              </div>
            </div>
            <button type="button" className="sanctuary-journey-presence" onClick={() => navigate('/prayer')}>
              <span>
                <strong>{answeredPrayersCount == null ? '—' : answeredPrayersCount}</strong>
                <p>{t('faithJourney.prayersAnsweredHint')}</p>
              </span>
              <span aria-hidden="true">→</span>
            </button>
            <section className="sanctuary-walk" aria-label={t('faithJourney.walkTitle', { defaultValue: 'My Walk with Christ' })}>
              <WalkGroup title={t('faithJourney.walkReading', { defaultValue: 'Reading' })} empty={t('faithJourney.walkEmpty', { defaultValue: 'Nothing recorded here yet.' })}>
                {walk.reading ? <p>{walk.reading}</p> : null}
              </WalkGroup>
              <WalkGroup title={t('faithJourney.walkMemorized', { defaultValue: 'Memorized verses' })} empty={t('faithJourney.walkEmpty', { defaultValue: 'Nothing recorded here yet.' })}>
                {walk.memorized.map((item) => <p key={item}>{item}</p>)}
              </WalkGroup>
              <WalkGroup title={t('faithJourney.walkJournal', { defaultValue: 'Journal reflections' })} empty={t('faithJourney.walkEmpty', { defaultValue: 'Nothing recorded here yet.' })}>
                {walk.journal.map((item) => (
                  <article key={item.id} className="sanctuary-walk-entry">
                    <p>{item.verse_reference ? `${item.verse_reference} — ` : ''}{journalPreview(item.content)}</p>
                    <button
                      type="button"
                      className="sanctuary-walk-open"
                      onClick={() => navigate('/journal', { state: { openEntryId: item.id } })}
                    >
                      {t('faithJourney.openJournalEntry', { defaultValue: 'Open full entry' })}
                    </button>
                  </article>
                ))}
              </WalkGroup>
              <WalkGroup title={t('faithJourney.walkPrayers', { defaultValue: 'Recorded prayers' })} empty={t('faithJourney.walkEmpty', { defaultValue: 'Nothing recorded here yet.' })}>
                {walk.prayers.map((item) => <p key={item.id}>{item.prayer_text}</p>)}
              </WalkGroup>
              <WalkGroup title={t('faithJourney.walkAnswered', { defaultValue: 'Answered prayers' })} empty={t('faithJourney.walkEmpty', { defaultValue: 'Nothing recorded here yet.' })}>
                {walk.answered.map((item) => <p key={item.id}>{item.prayer_text}</p>)}
              </WalkGroup>
              <p className="sanctuary-journey-note">{t('faithJourney.walkPrivate', { defaultValue: 'Only you can see this record. It is not a measure of faith, and Scripture stays open.' })}</p>
            </section>
            <div className="sanctuary-journey-activities">
              <ActivityCard art={ACTIVITY_ART.trivia} title={t('faithJourney.cardTrivia')} subtitle={t('faithJourney.cardTriviaSub')} onStart={() => setView('trivia')} />
              <ActivityCard art={ACTIVITY_ART.flashcards} title={t('faithJourney.cardFlash')} subtitle={t('faithJourney.cardFlashSub')} onStart={() => setView('flashcards')} />
              <ActivityCard art={ACTIVITY_ART.achievements} title={t('faithJourney.cardMarks', { defaultValue: 'Kept marks' })} subtitle={t('faithJourney.cardMarksSub', { defaultValue: 'Progress you have already made stays here.' })} onStart={() => setView('achievements')} />
            </div>
            <div className="sanctuary-journey-stats">
              <div className="sanctuary-journey-stat">
                <strong>{loading ? '—' : stats.versesRead}</strong>
                <span>{t('faithJourney.statVerses')}</span>
              </div>
              <div className="sanctuary-journey-stat">
                <strong>{loading ? '—' : streakCount}</strong>
                <span>{t('faithJourney.statStreak')}</span>
              </div>
              <div className="sanctuary-journey-stat">
                <strong>{loading ? '—' : stats.badges}</strong>
                <span>{t('faithJourney.statBadges')}</span>
              </div>
            </div>
            <blockquote className="sanctuary-journey-scripture">
              <p className="sanctuary-hero-kicker">{t('faithJourney.vodLabel')}</p>
              <p>{t('faithJourney.vodQuote')}</p>
              <cite>{t('faithJourney.vodRef')}</cite>
            </blockquote>
            <p className="sanctuary-journey-note">{t('faithJourney.heroSubtitle')}</p>
          </div>
        </>
      ) : (
        <div className="sanctuary-journey-tool">
          {view === 'trivia' ? <BibleTrivia onExit={() => setView('hub')} fillVertical /> : null}
          {view === 'flashcards' ? <VerseFlashcards onExit={() => setView('hub')} fillVertical /> : null}
          {view === 'achievements' ? <Achievements onExit={() => setView('hub')} fillVertical /> : null}
        </div>
      )}
    </main>
  )
}
