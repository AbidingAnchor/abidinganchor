import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import { useNavigate, useLocation } from 'react-router-dom'
import {
  deleteJournalEntry,
  getJournalEntries,
  getJournalEntryLocalYmd,
  saveToJournal,
  markPrayerAnswered,
  fetchJournalWeekEntryLocalDates,
  getJournalWritingWeekColumnsMonSun,
  fetchJournalActivityLocalYmds,
  computeWritingStreakFromActivityDates,
} from '../utils/journal'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import { supabase } from '../lib/supabase'
import { WEEK_DAY_SHORT } from '../hooks/useStreakTracker'
import FirstJournalEntryCelebration from '../components/FirstJournalEntryCelebration'
import GuestPreviewBanner from '../components/GuestPreviewBanner'
import { useIsGuestSession } from '../hooks/useIsGuestSession'
import { useGuestSignupModal } from '../context/GuestSignupModalContext'
import {
  Check,
  CloudRain,
  Feather,
  Flame,
  Heart,
  HelpCircle,
  PenLine,
  Plus,
  Search,
  Shield,
  Sparkles,
} from 'lucide-react'
import '../styles/sanctuary-journal.css'

const MOOD_ICONS = {
  grateful: Heart,
  hopeful: Sparkles,
  faithful: Shield,
  struggling: CloudRain,
  loved: Heart,
  inspired: Flame,
  peaceful: Feather,
  seeking: HelpCircle,
}
const JOURNAL_MOUNT_DELAY_MS = 600

const MOOD_OPTIONS = [
  { id: 'grateful', emoji: '🙏', label: 'Grateful', color: '#D4A843' },
  { id: 'hopeful', emoji: '✨', label: 'Hopeful', color: '#5DCAA5' },
  { id: 'faithful', emoji: '💪', label: 'Faithful', color: '#378ADD' },
  { id: 'struggling', emoji: '😔', label: 'Struggling', color: '#D85A30' },
  { id: 'loved', emoji: '❤️', label: 'Loved', color: '#EC4899' },
  { id: 'inspired', emoji: '🔥', label: 'Inspired', color: '#F97316' },
  { id: 'peaceful', emoji: '😌', label: 'Peaceful', color: '#10B981' },
  { id: 'seeking', emoji: '🤔', label: 'Seeking', color: '#8B5CF6' },
]

function getMoodDisplay(moodId) {
  const mood = MOOD_OPTIONS.find(m => m.id === moodId)
  return mood || { id: '', emoji: '✍️', label: 'Reflection', color: '#D4A843' }
}

function MoodMark({ moodId }) {
  const mood = getMoodDisplay(moodId)
  const Icon = MOOD_ICONS[mood.id] || PenLine
  return (
    <span className="sanctuary-journal-mood">
      <Icon size={14} aria-hidden="true" />
      {mood.label}
    </span>
  )
}

function getPromptForEntryDate(iso, prompts) {
  if (!prompts?.length) return { prompt: '', verse: '' }
  const d = iso ? new Date(iso) : new Date()
  const idx = d.getDate() % prompts.length
  return prompts[idx]
}

function getDaysAgo(iso) {
  const entryDate = new Date(iso)
  const today = new Date()
  const diffTime = Math.abs(today - entryDate)
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24))
}

/** Local calendar YYYY-MM-DD from a Date (for generated dates in streak / week helpers). */
function toLocalYmd(d) {
  if (!d || Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function localTodayYmd() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Monday 00:00 local of this week; uses noon anchor to avoid DST edge cases. */
function getMondayOfWeek(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 12, 0, 0, 0)
  const day = x.getDay()
  const diff = day === 0 ? -6 : 1 - day
  x.setDate(x.getDate() + diff)
  x.setHours(0, 0, 0, 0)
  return x
}

function isInCurrentCalendarWeek(ymd) {
  if (!ymd || typeof ymd !== 'string') return false
  const monday = getMondayOfWeek(new Date())
  for (let i = 0; i < 7; i++) {
    const dt = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i, 12, 0, 0, 0)
    if (toLocalYmd(dt) === ymd) return true
  }
  return false
}

function isInThisMonth(ymd) {
  if (!ymd || typeof ymd !== 'string') return false
  const parts = ymd.split('-').map(Number)
  if (parts.length !== 3 || parts.some(Number.isNaN)) return false
  const [y, m] = parts
  const n = new Date()
  return y === n.getFullYear() && m - 1 === n.getMonth()
}

function Journal() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const isGuestSession = useIsGuestSession()
  const { openGuestSignupModal } = useGuestSignupModal()
  const navigate = useNavigate()
  const location = useLocation()
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [selectedMood, setSelectedMood] = useState('')
  const [writingStreak, setWritingStreak] = useState(0)
  const [totalEntries, setTotalEntries] = useState(0)
  const [prayerCount, setPrayerCount] = useState(0)
  const [randomPastEntry, setRandomPastEntry] = useState(null)
  const [showCelebration, setShowCelebration] = useState(false)
  const [showCloseButton, setShowCloseButton] = useState(false)
  
  // Prayer share prompt state
  const [showPrayerSharePrompt, setShowPrayerSharePrompt] = useState(false)
  const [pendingPrayerText, setPendingPrayerText] = useState('')
  const [sharingToPrayerWall, setSharingToPrayerWall] = useState(false)
  const [showToast, setShowToast] = useState(false)
  const [showFirstEntryCelebration, setShowFirstEntryCelebration] = useState(false)
  /** Local YYYY-MM-DD with ≥1 journal entry this calendar week (Mon–Sun, resets Mon 00:00 local). */
  const [journalWeekLocalDates, setJournalWeekLocalDates] = useState([])

  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [entryFilter, setEntryFilter] = useState('all')
  const [entriesExpanded, setEntriesExpanded] = useState(false)
  const [showReaderModal, setShowReaderModal] = useState(null)
  const [showSimpleComposeModal, setShowSimpleComposeModal] = useState(false)
  const [showMoodPicker, setShowMoodPicker] = useState(false)
  const [selectedMoodForNew, setSelectedMoodForNew] = useState(null)
  const [editingEntry, setEditingEntry] = useState(null)
  const [simpleComposeDraft, setSimpleComposeDraft] = useState('')
  const [simpleComposeSaving, setSimpleComposeSaving] = useState(false)

  const prompts = useMemo(() => {
    const list = t('journal.prompts', { returnObjects: true })
    return Array.isArray(list) ? list : []
  }, [t, i18n.language])

  const localeOpts = useMemo(
    () => ({ month: 'long', day: 'numeric', year: 'numeric' }),
    [],
  )

  const normalizeEntry = useCallback(
    (entry) => {
      const loc = i18n.resolvedLanguage || i18n.language || 'en'
      const savedDate = entry.created_at
        ? new Date(entry.created_at).toLocaleDateString(loc, localeOpts)
        : new Date().toLocaleDateString(loc, localeOpts)
      return {
        id: String(entry.id),
        reference: entry.verse_reference || '',
        note: entry.content || '',
        date: savedDate,
        created_at: entry.created_at || null,
        local_date: getJournalEntryLocalYmd(entry),
        mood: entry.mood || '',
        entry_type: entry.entry_type || 'reflection',
        answered: entry.answered || false,
      }
    },
    [i18n.language, i18n.resolvedLanguage, localeOpts],
  )

  const getEntryTitle = useCallback(
    (entry) => {
      const line = (entry.note || '').split('\n')[0]?.trim()
      return line || t('journal.untitled')
    },
    [t],
  )

  const getEntryBodyPreview = useCallback(
    (entry) => {
      const full = (entry.note || '').trim()
      if (!full) {
        const p = getPromptForEntryDate(entry.created_at, prompts)
        return `${p.prompt} — ${p.verse}`
      }
      if (full.length > 80) return `${full.slice(0, 80).trim()}...`
      return full
    },
    [prompts],
  )

  useEffect(() => {
    setEntriesExpanded(false)
  }, [entryFilter, searchQuery])

  useEffect(() => {
    const de = location.state?.dailyEncounter
    if (de) {
      setVerseReference(de.reference || '')
      setVerseText(de.verseText || '')
      setReflection([de.reflection, de.prompt].filter(Boolean).join('\n\n'))
      setCurrentStep(2)
      setShowModal(true)
      navigate(location.pathname, { replace: true, state: {} })
      return
    }
    const openEntryId = location.state?.openEntryId
    if (!openEntryId || !entries.length) return
    const match = entries.find((entry) => String(entry.id) === String(openEntryId))
    if (!match) return
    setShowReaderModal(match)
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.state, location.pathname, navigate, entries])

  // Guided entry flow state
  const [currentStep, setCurrentStep] = useState(1)
  const [verseReference, setVerseReference] = useState('')
  const [verseText, setVerseText] = useState('')
  const [reflection, setReflection] = useState('')
  const [prayer, setPrayer] = useState('')
  const [gratitude, setGratitude] = useState('')

  useEffect(() => {
    let timer
    if (showCelebration) {
      timer = setTimeout(() => {
        setShowCloseButton(true)
      }, 1500)
    }
    return () => {
      if (timer) clearTimeout(timer)
      if (!showCelebration) setShowCloseButton(false)
    }
  }, [showCelebration])

  useEffect(() => {
    let active = true
    const load = async () => {
      if (!user?.id) {
        setJournalWeekLocalDates([])
        setEntries([])
        setLoading(false)
        return
      }
      await new Promise((resolve) => setTimeout(resolve, JOURNAL_MOUNT_DELAY_MS))
      if (!active) return
      setLoading(true)
      const data = await getJournalEntries(user.id)
      const activityYmds = await fetchJournalActivityLocalYmds(user.id)
      const weekDates = await fetchJournalWeekEntryLocalDates(user.id)
      if (!active) return
      setJournalWeekLocalDates(weekDates)
      setEntries((data || []).map(normalizeEntry))
      setWritingStreak(computeWritingStreakFromActivityDates(activityYmds))
      const entryLen = (data || []).length
      setTotalEntries(entryLen)
      try {
        const jk = userStorageKey(user.id, 'journal-entry-count')
        const prev = parseInt(localStorage.getItem(jk) || '0', 10)
        localStorage.setItem(jk, String(Math.max(prev, entryLen)))
      } catch {
        /* ignore */
      }
      setPrayerCount((data || []).filter(e => e.entry_type === 'prayer' && e.answered === true).length)

      // Get entries older than 7 days
      const sevenDaysAgo = new Date()
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
      const oldEntries = (data || []).filter(e => new Date(e.created_at) < sevenDaysAgo)
      if (oldEntries.length > 0) {
        const randomEntry = oldEntries[Math.floor(Math.random() * oldEntries.length)]
        if (active) setRandomPastEntry(normalizeEntry(randomEntry))
      }

      setLoading(false)
    }
    load()
    return () => { active = false }
  }, [user?.id, normalizeEntry])

  const handleDeleteEntry = async (entry) => {
    if (isGuestSession) {
      openGuestSignupModal()
      return
    }
    await deleteJournalEntry(entry.id)
    const nextEntries = await getJournalEntries(user?.id)
    setJournalWeekLocalDates(await fetchJournalWeekEntryLocalDates(user?.id))
    setEntries((nextEntries || []).map(normalizeEntry))
    setWritingStreak(computeWritingStreakFromActivityDates(await fetchJournalActivityLocalYmds(user?.id)))
    setTotalEntries((nextEntries || []).length)
    setPrayerCount((nextEntries || []).filter(e => e.entry_type === 'prayer' && e.answered === true).length)
  }

  const handleMarkAnswered = async (entry) => {
    if (isGuestSession) {
      openGuestSignupModal()
      return
    }
    const updated = await markPrayerAnswered(entry.id)
    if (updated) {
      setEntries(prev => prev.map(e =>
        e.id === entry.id ? { ...e, answered: true } : e
      ))
      const full = await getJournalEntries(user?.id)
      setPrayerCount((full || []).filter(e => e.entry_type === 'prayer' && e.answered === true).length)
      setShowCelebration(true)
    }
  }

  const handleOpenModal = () => {
    setShowMoodPicker(true)
    setSelectedMoodForNew(null)
    setSimpleComposeDraft('')
  }

  const handleMoodSelect = (mood) => {
    setSelectedMoodForNew(mood)
    setShowMoodPicker(false)
    setShowSimpleComposeModal(true)
  }

  const handleEditEntry = (entry) => {
    setEditingEntry(entry)
    setSimpleComposeDraft(entry.note || '')
    setSelectedMoodForNew(entry.mood ? getMoodDisplay(entry.mood) : null)
    setShowReaderModal(null)
    setShowSimpleComposeModal(true)
  }

  const handleOpenGuidedModal = () => {
    setCurrentStep(1)
    setVerseReference('')
    setVerseText('')
    setReflection('')
    setPrayer('')
    setGratitude('')
    setSelectedMood('')
    setShowModal(true)
  }

  const handleNextStep = () => {
    if (currentStep < 4) {
      setCurrentStep(currentStep + 1)
    }
  }

  const handlePreviousStep = () => {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1)
    }
  }

  const handleSaveGuidedEntry = async () => {
    if (!reflection.trim()) return
    if (isGuestSession) {
      openGuestSignupModal()
      return
    }

    setSaving(true)
    
    const saved = await saveToJournal({
      verse: verseText.trim() || null,
      reference: verseReference.trim() || null,
      note: reflection.trim(),
      prayer: prayer.trim() || null,
      gratitude: gratitude.trim() || null,
      tags: [t('journal.entryTagReflection')],
      userId: user?.id,
      mood: selectedMood || null,
      entry_type: 'guided',
    })
    
    setSaving(false)
    
    if (!saved) return
    const { isFirstJournalEntry, ...savedRow } = saved
    if (isFirstJournalEntry) setShowFirstEntryCelebration(true)
    setEntries((prev) => [normalizeEntry(savedRow), ...prev])
    const full = await getJournalEntries(user?.id)
    setJournalWeekLocalDates(await fetchJournalWeekEntryLocalDates(user?.id))
    setWritingStreak(computeWritingStreakFromActivityDates(await fetchJournalActivityLocalYmds(user?.id)))
    setTotalEntries((full || []).length)
    setPrayerCount((full || []).filter(e => e.entry_type === 'prayer' && e.answered === true).length)
    
    // Check if this is a prayer entry and show share prompt
    const prayerText = prayer.trim() || reflection.trim()
    if (prayerText) {
      setPendingPrayerText(prayerText)
      setShowPrayerSharePrompt(true)
    }
    
    // Reset form
    setCurrentStep(1)
    setVerseReference('')
    setVerseText('')
    setReflection('')
    setPrayer('')
    setGratitude('')
    setSelectedMood('')
    setShowModal(false)
  }

  const handleShareToPrayerWall = async () => {
    if (!pendingPrayerText.trim() || !user?.id) return
    
    try {
      setSharingToPrayerWall(true)
      const { error } = await supabase
        .from('prayer_wall')
        .insert({
          content: pendingPrayerText.trim(),
          user_id: user.id,
          is_anonymous: true,
          praying_count: 0,
        })
      
      if (error) throw error
      
      // Show confirmation toast
      setShowPrayerSharePrompt(false)
      setPendingPrayerText('')
      
      // Show toast notification
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    } catch (error) {
      console.error('Error sharing to prayer wall:', error)
    } finally {
      setSharingToPrayerWall(false)
    }
  }

  const handleKeepPrivate = () => {
    setShowPrayerSharePrompt(false)
    setPendingPrayerText('')
  }

  const handleShareEntry = (entry) => {
    if (isGuestSession) {
      openGuestSignupModal()
      return
    }
    navigate('/share-card', {
      state: {
        verseReference: entry.reference || '',
        verseText: entry.verse || '',
        userReflection: entry.note || ''
      }
    })
  }

  const handleSimpleComposeSave = async () => {
    const text = simpleComposeDraft.trim()
    if (!text || !user?.id) {
      if (isGuestSession) openGuestSignupModal()
      return
    }

    setSimpleComposeSaving(true)
    try {
      if (editingEntry) {
        // Update existing entry
        const { error } = await supabase
          .from('journal_entries')
          .update({
            note: text,
            mood: selectedMoodForNew?.id || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingEntry.id)
        
        if (!error) {
          setEntries(prev => prev.map(e => e.id === editingEntry.id ? { ...e, note: text, mood: selectedMoodForNew?.id || null } : e))
        }
      } else {
        // Create new entry
        const saved = await saveToJournal({
          verse: null,
          reference: null,
          note: text,
          prayer: null,
          gratitude: null,
          tags: ['reflection'],
          userId: user.id,
          mood: selectedMoodForNew?.id || null,
          entry_type: 'reflection',
        })
        
        if (saved) {
          const { isFirstJournalEntry, ...savedRow } = saved
          if (isFirstJournalEntry) setShowFirstEntryCelebration(true)
          setEntries((prev) => [normalizeEntry(savedRow), ...prev])
          const full = await getJournalEntries(user?.id)
          setJournalWeekLocalDates(await fetchJournalWeekEntryLocalDates(user?.id))
          setWritingStreak(computeWritingStreakFromActivityDates(await fetchJournalActivityLocalYmds(user?.id)))
          setTotalEntries((full || []).length)
        }
      }
      
      setSimpleComposeDraft('')
      setSelectedMoodForNew(null)
      setEditingEntry(null)
      setShowSimpleComposeModal(false)
    } catch (error) {
      console.error('Error saving journal entry:', error)
    } finally {
      setSimpleComposeSaving(false)
    }
  }

  const filteredEntries = useMemo(() => {
    let list = [...entries]
    if (entryFilter === 'week') {
      list = list.filter((e) => isInCurrentCalendarWeek(getJournalEntryLocalYmd(e)))
    } else if (entryFilter === 'month') {
      list = list.filter((e) => isInThisMonth(getJournalEntryLocalYmd(e)))
    }
    const q = searchQuery.trim().toLowerCase()
    if (q) {
      list = list.filter((e) => {
        const title = getEntryTitle(e).toLowerCase()
        const body = (e.note || '').toLowerCase()
        const ref = (e.reference || '').toLowerCase()
        return title.includes(q) || body.includes(q) || ref.includes(q)
      })
    }
    return list
  }, [entries, entryFilter, searchQuery, getEntryTitle, t])

  const weekHeatmapDays = useMemo(() => {
    const activeYmds = new Set(journalWeekLocalDates)
    const todayYmd = localTodayYmd()
    const weekdayKeys = ['weekdayMon', 'weekdayTue', 'weekdayWed', 'weekdayThu', 'weekdayFri', 'weekdaySat', 'weekdaySun']
    const todayShortEn = new Date().toLocaleDateString('en-US', { weekday: 'short' })
    const cols = getJournalWritingWeekColumnsMonSun()
    return cols.map(({ shortEn, ymd }) => {
      const isToday = ymd === todayYmd
      const wi = WEEK_DAY_SHORT.indexOf(shortEn)
      return {
        ymd,
        filled: activeYmds.has(ymd),
        isToday,
        label: isToday ? todayShortEn : t(`journal.${weekdayKeys[wi]}`),
      }
    })
  }, [journalWeekLocalDates, t])

  const dailyPrompt = useMemo(() => getPromptForEntryDate(null, prompts), [prompts])

  const inspirationalQuotes = [
    "What is God speaking to you today?",
    "Where do you see His hand at work?",
    "What grace are you grateful for?",
    "How is He leading you forward?",
    "What truth is He revealing?",
    "Where do you need His peace?",
    "What promise are you holding onto?",
  ]

  const dailyQuote = useMemo(() => {
    const dayOfYear = Math.floor((new Date() - new Date(new Date().getFullYear(), 0, 0)) / 86400000)
    return inspirationalQuotes[dayOfYear % inspirationalQuotes.length]
  }, [])

  const visibleEntries = entriesExpanded ? filteredEntries : filteredEntries.slice(0, 5)

  return (
    <>
    <main className="content-scroll sanctuary-journal">
      {!showReaderModal && (
        <section className="sanctuary-journal-hero" aria-labelledby="sanctuary-journal-title">
          <img
            className="sanctuary-journal-hero-image"
            src={`${import.meta.env.BASE_URL}images/sanctuary-journal.webp`}
            alt=""
            fetchPriority="high"
            width="1600"
            height="900"
          />
          <div className="sanctuary-journal-hero-copy">
            <p className="sanctuary-hero-kicker">{t('journal.pageTitle')}</p>
            <h1 id="sanctuary-journal-title" className="sanctuary-journal-title">{t('journal.myJournal')}</h1>
            <p className="sanctuary-journal-lede">{t('journal.pageSubtitle')}</p>
            <p className="sanctuary-journal-quote">{dailyQuote}</p>
          </div>
        </section>
      )}

      <div className="sanctuary-journal-body">
        {!showReaderModal && (
          <>
            <GuestPreviewBanner compact />
            <div className="sanctuary-journal-stats">
              <div className="sanctuary-journal-stat">
                <strong>{totalEntries}</strong>
                <span>{totalEntries === 1 ? t('journal.entrySingular') : t('journal.entryPlural')}</span>
              </div>
              <div className="sanctuary-journal-stat">
                <strong>{writingStreak}</strong>
                <span>{t('journal.dayStreaklabel')}</span>
              </div>
              <div className="sanctuary-journal-stat">
                <strong>{prayerCount}</strong>
                <span>{t('journal.prayersLabel')}</span>
              </div>
            </div>
            <div className="sanctuary-journal-week">
              {weekHeatmapDays.map((day) => (
                <span
                  key={day.ymd}
                  className="sanctuary-journal-day"
                  data-filled={day.filled || undefined}
                  data-today={day.isToday || undefined}
                  title={day.label}
                >
                  <i />
                  {day.label}
                </span>
              ))}
            </div>
            <button type="button" className="sanctuary-button sanctuary-button-gold sanctuary-journal-new" onClick={handleOpenModal}>
              <Plus size={18} aria-hidden="true" />
              {t('journal.newEntry')}
            </button>
          </>
        )}

        {!showReaderModal ? (
          loading ? (
            <p className="sanctuary-journal-loading">{t('common.loading')}</p>
          ) : entries.length > 0 ? (
            <div>
              <div className="sanctuary-journal-toolbar">
                <p>{t('journal.entriesLabel')}</p>
                <button
                  type="button"
                  className="sanctuary-journal-icon-button"
                  onClick={() => setSearchOpen((open) => !open)}
                  aria-label={t('journal.searchAria')}
                  aria-pressed={searchOpen}
                >
                  <Search size={18} aria-hidden="true" />
                </button>
              </div>
              {searchOpen && (
                <input
                  type="search"
                  className="sanctuary-journal-search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t('journal.searchPlaceholder')}
                />
              )}
              <div className="sanctuary-journal-filters">
                {(['all', 'week', 'month']).map((key) => {
                  const label = key === 'all' ? t('journal.filterAll') : key === 'week' ? t('journal.filterWeek') : t('journal.filterMonth')
                  return (
                    <button
                      key={key}
                      type="button"
                      className="sanctuary-journal-filter"
                      aria-pressed={entryFilter === key}
                      onClick={() => setEntryFilter(key)}
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              {filteredEntries.length === 0 ? (
                <p className="sanctuary-journal-empty-filter">{t('journal.noMatch')}</p>
              ) : (
                <>
                  <div className="sanctuary-journal-list">
                    {visibleEntries.map((entry) => {
                      const date = new Date(entry.created_at || Date.now())
                      const dateLabel = date.toLocaleDateString(i18n.language, {
                        weekday: 'long',
                        month: 'long',
                        day: 'numeric',
                        year: 'numeric',
                      })
                      const full = (entry.note || '').trim()
                      const first = full.split('\n')[0]?.trim() || ''
                      const title = first
                        ? (first.length > 96 ? `${first.slice(0, 96).trim()}…` : first)
                        : t('journal.untitled')
                      const rest = full.slice(first.length).replace(/\s+/g, ' ').trim()
                      const preview = rest || (first.length > 96 ? first.slice(96).trim() : (!full ? getEntryBodyPreview(entry) : ''))
                      const wordCount = full.split(/\s+/).filter(Boolean).length
                      const readTime = Math.max(1, Math.ceil(wordCount / 200))
                      return (
                        <article
                          key={entry.id}
                          className="sanctuary-journal-card"
                          onClick={() => setShowReaderModal(entry)}
                          onKeyDown={(event) => {
                            if (event.key === 'Enter' || event.key === ' ') {
                              event.preventDefault()
                              setShowReaderModal(entry)
                            }
                          }}
                          role="button"
                          tabIndex={0}
                        >
                          <p className="sanctuary-journal-date">{dateLabel}</p>
                          <h2>{title}</h2>
                          {preview ? <p className="sanctuary-journal-preview">{preview}</p> : null}
                          <div className="sanctuary-journal-card-meta">
                            {entry.mood ? <MoodMark moodId={entry.mood} /> : null}
                            {entry.entry_type === 'prayer' && entry.answered ? (
                              <span className="sanctuary-journal-answered">
                                <Check size={14} aria-hidden="true" />
                                {t('prayer.statAnswered')}
                              </span>
                            ) : null}
                            <span>{wordCount} {t('journal.wordsLabel', { count: wordCount })}</span>
                            <span>{readTime} {t('journal.minReadLabel')}</span>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                  {filteredEntries.length > 5 && (
                    <button type="button" className="sanctuary-journal-more" onClick={() => setEntriesExpanded((expanded) => !expanded)}>
                      {entriesExpanded ? t('journal.showFewer') : t('journal.seeAll')}
                    </button>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="sanctuary-journal-empty">
              <h2>{t('journal.emptyTitle')}</h2>
              <p>{t('journal.emptySub')}</p>
            </div>
          )
        ) : (
          <div className="sanctuary-journal-reader">
            <div className="sanctuary-journal-reader-bar">
              <button type="button" className="sanctuary-journal-text-button" onClick={() => setShowReaderModal(null)}>
                {t('journal.backStep')}
              </button>
              <div className="sanctuary-journal-reader-actions">
                <button type="button" className="sanctuary-journal-quiet-button" onClick={() => handleEditEntry(showReaderModal)}>
                  {t('common.edit')}
                </button>
                <button type="button" className="sanctuary-journal-quiet-button" data-danger onClick={() => handleDeleteEntry(showReaderModal)}>
                  {t('common.delete')}
                </button>
              </div>
            </div>
            <div>
              <p className="sanctuary-journal-date">
                {new Date(showReaderModal.created_at || Date.now()).toLocaleDateString(i18n.language, {
                  weekday: 'long',
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </p>
              <h1>{getEntryTitle(showReaderModal)}</h1>
              {showReaderModal.mood ? <MoodMark moodId={showReaderModal.mood} /> : null}
            </div>
            <p className="sanctuary-journal-note">{showReaderModal.note || getEntryBodyPreview(showReaderModal)}</p>
            {showReaderModal.reference ? <p className="sanctuary-journal-reference">{showReaderModal.reference}</p> : null}
            <p className="sanctuary-journal-reader-meta">
              {(showReaderModal.note || '').split(/\s+/).filter(Boolean).length} {t('journal.wordsLabel', { count: (showReaderModal.note || '').split(/\s+/).filter(Boolean).length })}
              {' · '}
              {Math.max(1, Math.ceil((showReaderModal.note || '').split(/\s+/).filter(Boolean).length / 200))} {t('journal.minReadLabel')}
            </p>
          </div>
        )}
      </div>
    </main>
      {/* Mood Picker Modal */}
      {showMoodPicker && typeof document !== 'undefined' ? createPortal(
        <>
          <div className="sanctuary-journal-scrim" aria-hidden="true" onClick={() => setShowMoodPicker(false)} />
          <div className="sanctuary-journal-sheet" role="dialog" aria-modal="true" onClick={(event) => event.stopPropagation()}>
            <h2>How are you feeling?</h2>
            <p>Choose a mood to tag your entry</p>
            <div className="sanctuary-journal-moods">
              {MOOD_OPTIONS.map((mood) => {
                const Icon = MOOD_ICONS[mood.id] || PenLine
                return (
                  <button key={mood.id} type="button" className="sanctuary-journal-mood-choice" onClick={() => handleMoodSelect(mood)}>
                    <Icon size={16} aria-hidden="true" />
                    <span>{mood.label}</span>
                  </button>
                )
              })}
            </div>
            <button type="button" className="sanctuary-journal-text-button" onClick={() => setShowMoodPicker(false)}>
              {t('common.cancel')}
            </button>
          </div>
        </>,
        document.body,
      ) : null}

      {/* Simple Compose Modal */}
      {showSimpleComposeModal && typeof document !== 'undefined' ? createPortal(
        <>
          <div
            className="sanctuary-journal-scrim"
            aria-hidden="true"
            onClick={() => setShowSimpleComposeModal(false)}
          />
          <div
            className="sanctuary-journal-editor"
            role="dialog"
            aria-modal="true"
            aria-label={editingEntry ? t('common.edit') : t('journal.newEntry')}
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sanctuary-journal-editor-bar">
              <button
                type="button"
                className="sanctuary-journal-text-button"
                onClick={() => {
                  setShowSimpleComposeModal(false)
                  setSimpleComposeDraft('')
                  setSelectedMoodForNew(null)
                  setEditingEntry(null)
                }}
              >
                {t('common.cancel')}
              </button>
              <p className="sanctuary-journal-editor-date">
                {new Date().toLocaleDateString(i18n.language, { weekday: 'long', month: 'long', day: 'numeric' })}
              </p>
              <button
                type="button"
                className="sanctuary-button sanctuary-button-gold sanctuary-journal-save"
                onClick={handleSimpleComposeSave}
                disabled={simpleComposeSaving || !simpleComposeDraft.trim()}
              >
                {simpleComposeSaving ? t('common.saving') : t('journal.saveEntry')}
              </button>
            </div>
            {selectedMoodForNew?.label ? (
              <p className="sanctuary-journal-editor-mood">
                {selectedMoodForNew.label}
              </p>
            ) : null}
            <textarea
              className="sanctuary-journal-editor-input"
              value={simpleComposeDraft}
              onChange={(event) => setSimpleComposeDraft(event.target.value)}
              placeholder={t('journal.writeFreely')}
              autoFocus
            />
            <p className="sanctuary-journal-editor-meta">
              {simpleComposeDraft.trim().split(/\s+/).filter(Boolean).length} {t('journal.wordsLabel', { count: simpleComposeDraft.trim().split(/\s+/).filter(Boolean).length })}
              {' · '}
              {Math.max(1, Math.ceil(simpleComposeDraft.trim().split(/\s+/).filter(Boolean).length / 200))} {t('journal.minReadLabel')}
            </p>
          </div>
        </>,
        document.body,
      ) : null}
      {showModal && typeof document !== 'undefined' ? createPortal(
          <>
            <div
              className="sanctuary-journal-scrim"
              aria-hidden="true"
              style={{
                position: 'fixed',
                inset: 0,
              }}
              onClick={() => {
                setShowModal(false)
                setCurrentStep(1)
                setVerseReference('')
                setVerseText('')
                setReflection('')
                setPrayer('')
                setGratitude('')
                setSelectedMood('')
              }}
            />
            <div
              className="sanctuary-journal-sheet sanctuary-journal-guided"
              role="dialog"
              aria-modal="true"
              aria-labelledby="journal-guided-flow-title"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                zIndex: 10041,
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                width: 'min(90vw, 390px)',
                maxWidth: '100%',
                maxHeight: '85vh',
                overflowY: 'auto',
                WebkitOverflowScrolling: 'touch',
                boxSizing: 'border-box',
                borderRadius: '20px',
                padding: '24px 20px max(20px, env(safe-area-inset-bottom))',
                background: 'rgba(10, 15, 40, 0.97)',
                border: '1px solid rgba(212, 168, 67, 0.22)',
                boxShadow: '0 20px 56px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 0, 0, 0.2)',
              }}
            >
            {/* Progress Bar */}
            <div style={{
              marginBottom: '24px'
            }}>
              <div style={{
                height: '4px',
                background: 'rgba(255,255,255,0.1)',
                borderRadius: '2px',
                marginBottom: '8px'
              }}>
                <div style={{
                  height: '100%',
                  background: '#D4A843',
                  borderRadius: '2px',
                  width: `${(currentStep / 4) * 100}%`,
                  transition: 'width 0.3s ease'
                }} />
              </div>
              <p
                id="journal-guided-flow-title"
                style={{
                  color: '#D4A843',
                  fontSize: '12px',
                  fontWeight: 600,
                  textAlign: 'center',
                  margin: 0,
                }}
              >
                {t('journal.stepProgress', { current: currentStep })}
              </p>
            </div>

            {/* Step 1 - Verse */}
            {currentStep === 1 && (
              <div>
                <h2 style={{
                  color: '#D4A843',
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '8px',
                  textAlign: 'center'
                }}>
                  {t('journal.stepVerse')}
                </h2>
                <p style={{
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  textAlign: 'center',
                  marginBottom: '20px'
                }}>
                  {t('journal.stepVerseQ')}
                </p>
                
                <input
                  type="text"
                  value={verseReference}
                  onChange={(e) => setVerseReference(e.target.value)}
                  placeholder={t('journal.refPlaceholder')}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--gold-border)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    padding: '12px 16px',
                    width: '100%',
                    marginBottom: '12px',
                    fontSize: '16px',
                    outline: 'none'
                  }}
                />
                
                <textarea
                  value={verseText}
                  onChange={(e) => setVerseText(e.target.value)}
                  placeholder={t('journal.pasteVerse')}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--gold-border)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    padding: '12px 16px',
                    width: '100%',
                    minHeight: '120px',
                    fontSize: '16px',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>
            )}

            {/* Step 2 - Reflection */}
            {currentStep === 2 && (
              <div>
                <h2 style={{
                  color: '#D4A843',
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '8px',
                  textAlign: 'center'
                }}>
                  {t('journal.stepReflection')}
                </h2>
                <p style={{
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  textAlign: 'center',
                  marginBottom: '20px'
                }}>
                  {t('journal.stepReflectionQ')}
                </p>
                
                <textarea
                  value={reflection}
                  onChange={(e) => setReflection(e.target.value)}
                  placeholder={t('journal.writeFreely')}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--gold-border)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    padding: '12px 16px',
                    width: '100%',
                    minHeight: '180px',
                    fontSize: '16px',
                    outline: 'none',
                    resize: 'none'
                  }}
                />
              </div>
            )}

            {/* Step 3 - Prayer */}
            {currentStep === 3 && (
              <div>
                <h2 style={{
                  color: '#D4A843',
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '8px',
                  textAlign: 'center'
                }}>
                  {t('journal.stepPrayer')}
                </h2>
                <p style={{
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  textAlign: 'center',
                  marginBottom: '20px'
                }}>
                  {t('journal.stepPrayerQ')}
                </p>
                
                <textarea
                  value={prayer}
                  onChange={(e) => setPrayer(e.target.value)}
                  placeholder={t('journal.talkToGod')}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--gold-border)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    padding: '12px 16px',
                    width: '100%',
                    minHeight: '180px',
                    fontSize: '16px',
                    outline: 'none',
                    resize: 'none',
                    boxShadow: '0 0 12px rgba(212,168,67,0.4)'
                  }}
                />
              </div>
            )}

            {/* Step 4 - Gratitude */}
            {currentStep === 4 && (
              <div>
                <h2 style={{
                  color: '#D4A843',
                  fontSize: '18px',
                  fontWeight: 700,
                  marginBottom: '8px',
                  textAlign: 'center'
                }}>
                  {t('journal.stepGratitude')}
                </h2>
                <p style={{
                  color: 'var(--text-secondary)',
                  fontSize: '14px',
                  textAlign: 'center',
                  marginBottom: '20px'
                }}>
                  {t('journal.stepGratitudeQ')}
                </p>
                
                <textarea
                  value={gratitude}
                  onChange={(e) => setGratitude(e.target.value)}
                  placeholder={t('journal.gratitudePlaceholder')}
                  style={{
                    background: 'var(--input-bg)',
                    border: '1px solid var(--gold-border)',
                    borderRadius: '12px',
                    color: 'var(--text-primary)',
                    padding: '12px 16px',
                    width: '100%',
                    minHeight: '180px',
                    fontSize: '16px',
                    outline: 'none',
                    resize: 'none'
                  }}
                />

                <button
                  type="button"
                  onClick={handleSaveGuidedEntry}
                  disabled={saving || !reflection.trim()}
                  style={{
                    background: saving || !reflection.trim() ? 'rgba(212,168,67,0.5)' : '#D4A843',
                    color: '#0a1a3e',
                    fontWeight: 700,
                    borderRadius: '50px',
                    padding: '14px',
                    width: '100%',
                    border: 'none',
                    cursor: saving || !reflection.trim() ? 'not-allowed' : 'pointer',
                    fontSize: '16px',
                    marginTop: '16px',
                    opacity: saving || !reflection.trim() ? 0.7 : 1
                  }}
                >
                  {saving ? t('journal.saving') : t('journal.saveEntry')}
                </button>
              </div>
            )}

            {/* Navigation Buttons */}
            <div style={{
              display: 'flex',
              gap: '12px',
              marginTop: '20px'
            }}>
              {currentStep > 1 && (
                <button
                  type="button"
                  onClick={handlePreviousStep}
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: '1px solid rgba(212,168,67,0.4)',
                    color: '#D4A843',
                    borderRadius: '50px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 600,
                    cursor: 'pointer'
                  }}
                >
                  {t('journal.backStep')}
                </button>
              )}
              
              {currentStep < 4 && (
                <button
                  type="button"
                  onClick={handleNextStep}
                  style={{
                    flex: 1,
                    background: '#D4A843',
                    color: '#0a1a3e',
                    borderRadius: '50px',
                    padding: '12px',
                    fontSize: '14px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: 'none'
                  }}
                >
                  {t('common.next')} →
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                setShowModal(false)
                setCurrentStep(1)
                setVerseReference('')
                setVerseText('')
                setReflection('')
                setPrayer('')
                setGratitude('')
                setSelectedMood('')
              }}
              style={{
                background: 'none',
                color: 'var(--text-muted)',
                border: 'none',
                cursor: 'pointer',
                fontSize: '14px',
                width: '100%',
                padding: '8px',
                marginTop: '12px'
              }}
            >
              {t('common.cancel')}
            </button>
          </div>
        </>,
        document.body,
      ) : null}

      {showCelebration && (
        <div style={{
          position: 'fixed',
          inset: 0,
          zIndex: 2000,
          background: 'rgba(10,15,30,0.97)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          animation: 'fadeIn 0.4s ease'
        }}>
          <div className="celebration-glow" style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)'
          }} />
          <h1 style={{
            fontFamily: 'Cinzel, serif',
            fontSize: '48px',
            fontWeight: 700,
            color: 'var(--text-primary)',
            marginBottom: '16px',
            textAlign: 'center',
            animation: 'fadeIn 0.4s ease 0.2s both'
          }}>
            {t('journal.celebrationTitle')}
          </h1>
          <p style={{
            fontSize: '18px',
            color: 'rgba(255,255,255,0.8)',
            marginBottom: '24px',
            textAlign: 'center',
            animation: 'fadeIn 0.4s ease 0.3s both'
          }}>
            {t('journal.celebrationSub')}
          </p>
          <p style={{
            fontFamily: 'Cinzel, serif',
            fontSize: '20px',
            fontStyle: 'italic',
            color: '#D4A843',
            marginBottom: '40px',
            textAlign: 'center',
            animation: 'fadeIn 0.4s ease 0.4s both'
          }}>
            {t('journal.celebrationRef')}
          </p>
          {showCloseButton && (
            <button
              type="button"
              onClick={() => setShowCelebration(false)}
              style={{
                background: '#D4A843',
                color: '#0a1a3e',
                fontWeight: 700,
                borderRadius: '50px',
                padding: '14px 40px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '16px',
                animation: 'fadeIn 0.4s ease'
              }}
            >
              {t('common.close')}
            </button>
          )}
        </div>
      )}

      {/* Prayer Share Prompt Modal — portal + layered backdrop (matches write modal) */}
      {showPrayerSharePrompt &&
        createPortal(
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.5)',
                zIndex: 10050,
              }}
              onClick={handleKeepPrivate}
            />
            <div
              role="dialog"
              className="journal-prayer-share-modal"
              aria-modal="true"
              aria-labelledby="journal-prayer-share-title"
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'fixed',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 10051,
                width: 'min(90vw, 360px)',
                maxWidth: '100%',
                maxHeight: '85vh',
                overflowY: 'auto',
                WebkitOverflowScrolling: 'touch',
                boxSizing: 'border-box',
                borderRadius: '16px',
                padding: '24px',
                background: 'rgba(10, 15, 40, 0.97)',
                border: '1px solid rgba(212, 168, 67, 0.22)',
                boxShadow: '0 20px 56px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 0, 0, 0.2)',
                color: '#F5EDD6',
                opacity: 1,
              }}
            >
              <div
                style={{
                  textAlign: 'center',
                  marginBottom: '20px',
                  color: '#F5EDD6',
                  opacity: 1,
                }}
              >
                <span
                  className="emoji"
                  style={{ fontSize: '32px', display: 'block', marginBottom: '12px', opacity: 1 }}
                  aria-hidden
                >
                  🙏
                </span>
                <h2
                  id="journal-prayer-share-title"
                  style={{
                    color: '#F5EDD6',
                    opacity: 1,
                    fontSize: '18px',
                    fontWeight: 700,
                    marginBottom: '12px',
                  }}
                >
                  {t('journal.sharePromptTitle')}
                </h2>
                <p
                  style={{
                    color: '#F5EDD6',
                    opacity: 1,
                    fontSize: '14px',
                    lineHeight: '1.5',
                    marginBottom: '8px',
                  }}
                >
                  {t('journal.sharePromptBody')}
                </p>
                <p
                  style={{
                    color: '#F5EDD6',
                    opacity: 1,
                    fontSize: '13px',
                    fontStyle: 'italic',
                  }}
                >
                  {t('journal.sharePromptNote')}
                </p>
              </div>
              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  opacity: 1,
                }}
              >
                <button
                  type="button"
                  className="journal-prayer-share-modal__primary"
                  onClick={handleShareToPrayerWall}
                  disabled={sharingToPrayerWall}
                  style={{
                    flex: 1,
                    background: '#D4A843',
                    color: '#0a1a3e',
                    fontWeight: 700,
                    borderRadius: '12px',
                    padding: '12px',
                    border: 'none',
                    cursor: sharingToPrayerWall ? 'not-allowed' : 'pointer',
                    fontSize: '14px',
                    opacity: sharingToPrayerWall ? 0.7 : 1,
                  }}
                >
                  {sharingToPrayerWall ? t('journal.sharing') : t('journal.shareAnon')}
                </button>
                <button
                  type="button"
                  className="journal-prayer-share-modal__secondary"
                  onClick={handleKeepPrivate}
                  style={{
                    flex: 1,
                    background: 'transparent',
                    border: '1px solid rgba(245, 237, 214, 0.45)',
                    color: '#F5EDD6',
                    opacity: 1,
                    fontWeight: 600,
                    borderRadius: '12px',
                    padding: '12px',
                    cursor: 'pointer',
                    fontSize: '14px',
                  }}
                >
                  {t('journal.keepPrivate')}
                </button>
              </div>
            </div>
          </>,
          document.body,
        )}

      {/* Toast Notification */}
      {showToast && (
        <div style={{
          position: 'fixed',
          top: '100px',
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 2001
        }}>
          <div className="glass px-6 py-3 rounded-full border border-[#D4A843]/50 bg-[#D4A843]/20">
            <p style={{
              color: '#D4A843',
              fontSize: '14px',
              fontWeight: 600,
              margin: 0
            }}>
              {t('journal.toastPrayer')}
            </p>
          </div>
        </div>
      )}

      <FirstJournalEntryCelebration
        open={showFirstEntryCelebration}
        onClose={() => setShowFirstEntryCelebration(false)}
      />
    </>
  )
}

export default Journal
