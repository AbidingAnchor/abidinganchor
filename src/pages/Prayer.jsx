import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, HandHeart, Plus } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import PrayerWall from './PrayerWall'
import GuidedPrayersSection from '../components/GuidedPrayersSection'
import GuestPreviewBanner from '../components/GuestPreviewBanner'
import { getGuestBrowse } from '../utils/guestBrowse'
import { useGuestSignupModal } from '../context/GuestSignupModalContext'
import { fetchVerse, isScriptureText } from '../utils/bibleTranslation'
import '../styles/sanctuary-prayer.css'

export default function Prayer() {
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { openGuestSignupModal } = useGuestSignupModal()
  const [mainTab, setMainTab] = useState('mine')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [AnsweredCount, setAnsweredCount] = useState(0)
  const [showAddModal, setShowAddModal] = useState(false)
  const [draft, setDraft] = useState('')
  const [saving, setSaving] = useState(false)
  const [pendingDeletePrayerId, setPendingDeletePrayerId] = useState(null)
  const [deletingPrayerId, setDeletingPrayerId] = useState(null)
  const [toast, setToast] = useState(null)
  const toastTimerRef = useRef(null)
  const [dailyVerseText, setDailyVerseText] = useState('')
  const [dailyVerseLoading, setDailyVerseLoading] = useState(true)

  const load = useCallback(async (opts = {}) => {
    const silent = opts.silent === true
    if (!user?.id) {
      console.log('[Prayer] No user ID, skipping load')
      setItems([])
      setAnsweredCount(0)
      setLoading(false)
      return
    }
    if (!silent) setLoading(true)
    try {
      console.log('[Prayer] Loading prayers for user:', user.id)
      const { data, error } = await supabase
        .from('personal_prayers')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      const rows = data || []
      console.log('[Prayer] Loaded', rows.length, 'prayers:', rows)
      setItems(rows)
      setAnsweredCount(rows.filter((r) => r.answered).length)
    } catch (e) {
      console.error('[Prayer] Error loading personal prayers:', e)
      console.error('[Prayer] Error details:', JSON.stringify(e, null, 2))
      if (!silent) setItems([])
    } finally {
      if (!silent) setLoading(false)
    }
  }, [user?.id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const seed = location.state?.dailyPrayerSeed
    if (!seed?.text?.trim()) return
    // Only auto-open modal if explicitly navigating with daily prayer seed
    // Clear the state to prevent re-triggering on refresh
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.state, location.pathname, navigate])

  useEffect(() => {
    const loadDailyVerse = async () => {
      setDailyVerseLoading(true)
      const lang = (i18n.resolvedLanguage || i18n.language || 'en').toLowerCase().split(/[-_]/)[0]
      const cacheKey = `verse-cache-${lang}-50-4-6`
      const cached = localStorage.getItem(cacheKey)
      if (cached && isScriptureText(cached)) {
        console.log('[Prayer] using cached verse')
        setDailyVerseText(cached)
        setDailyVerseLoading(false)
        return
      }
      if (cached) localStorage.removeItem(cacheKey)
      try {
        const text = await fetchVerse(50, 4, 6, lang)
        console.log('[Prayer] verse result:', text)
        if (isScriptureText(text)) localStorage.setItem(cacheKey, text)
        setDailyVerseText(isScriptureText(text) ? text : '')
      } catch (err) {
        console.error('[Prayer] Failed to fetch Philippians 4:6:', err)
        setDailyVerseText('')
      } finally {
        setDailyVerseLoading(false)
      }
    }

    loadDailyVerse()
  }, [i18n.resolvedLanguage, i18n.language])

  useEffect(() => {
    if (!showAddModal) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setShowAddModal(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showAddModal])

  useEffect(() => {
    if (!toast) return
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    toastTimerRef.current = setTimeout(() => setToast(null), 3800)
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current)
    }
  }, [toast])

  const addPrayer = async () => {
    const text = draft.trim()
    if (!text) return
    if (!user?.id) {
      if (getGuestBrowse()) openGuestSignupModal()
      return
    }
    setSaving(true)
    try {
      const { data: row, error } = await supabase
        .from('personal_prayers')
        .insert({
          user_id: user.id,
          prayer_text: text,
          answered: false,
        })
        .select()
        .single()
      if (error) throw error
      setDraft('')
      setShowAddModal(false)
      if (row) {
        setItems((prev) => {
          const next = [row, ...prev.filter((p) => p.id !== row.id)]
          return next
        })
      }
      await load({ silent: true })
    } catch (e) {
      console.error('Error saving prayer:', e)
    } finally {
      setSaving(false)
    }
  }

  const markAnswered = async (row) => {
    if (row.answered) {
      try {
        const { error } = await supabase
          .from('personal_prayers')
          .update({ answered: false, answered_at: null })
          .eq('id', row.id)
        if (error) throw error
        await load()
      } catch (e) {
        console.error(e)
      }
      return
    }
    try {
      const { error } = await supabase
        .from('personal_prayers')
        .update({
          answered: true,
          answered_at: new Date().toISOString(),
        })
        .eq('id', row.id)
      if (error) throw error
      setToast(t('prayer.toastFaithful'))
      await load()
    } catch (e) {
      console.error(e)
    }
  }

  const deletePrayer = async (row) => {
    if (!row?.id) return

    try {
      setDeletingPrayerId(row.id)
      const { error } = await supabase
        .from('personal_prayers')
        .delete()
        .eq('id', row.id)
      if (error) throw error

      setItems((prev) => prev.filter((item) => item.id !== row.id))
      setAnsweredCount((prev) => Math.max(0, prev - (row.answered ? 1 : 0)))
      setPendingDeletePrayerId((current) => (current === row.id ? null : current))
    } catch (e) {
      console.error('Error deleting prayer:', e)
    } finally {
      setDeletingPrayerId((current) => (current === row.id ? null : current))
    }
  }

  const onStillBelieving = () => {
    setToast(t('prayer.stillBelievingToast'))
  }

  const prayerPrompts = t('prayer.prompts', { returnObjects: true })
  const dailyPrompt = Array.isArray(prayerPrompts)
    ? prayerPrompts[new Date().getDate() % prayerPrompts.length]
    : ''

  return (
    <main className="content-scroll sanctuary-prayer">
      <section className="sanctuary-prayer-hero" aria-labelledby="sanctuary-prayer-title">
        <img
          className="sanctuary-prayer-hero-image"
          src={`${import.meta.env.BASE_URL}images/sanctuary-chapel.webp`}
          alt=""
          fetchPriority="high"
          width="1600"
          height="900"
        />
        <div className="sanctuary-prayer-hero-copy">
          <p className="sanctuary-hero-kicker">{t('prayer.heroKicker')}</p>
          <h1 id="sanctuary-prayer-title" className="sanctuary-prayer-title">
            {t('prayer.heroTitleBefore')}
            <em>{t('prayer.heroTitleAccent')}</em>
            {t('prayer.heroTitleAfter')}
          </h1>
          <p className="sanctuary-prayer-lede">{t('prayer.heroSubtitle')}</p>
        </div>
      </section>

      <div className="sanctuary-prayer-body">
        <GuestPreviewBanner compact />

        <div className="sanctuary-prayer-stats">
          <div className="sanctuary-prayer-stat">
            <strong>{items.length}</strong>
            <span>{t('prayer.statTotal')}</span>
          </div>
          <div className="sanctuary-prayer-stat">
            <strong>{AnsweredCount}</strong>
            <span>{t('prayer.statAnswered')}</span>
          </div>
        </div>

        <div className="sanctuary-prayer-tabs" role="tablist" aria-label={t('prayer.title')}>
          <button
            type="button"
            role="tab"
            id="prayer-tab-mine"
            className="sanctuary-prayer-tab"
            aria-selected={mainTab === 'mine'}
            aria-controls="prayer-panel-mine"
            onClick={() => setMainTab('mine')}
          >
            {t('prayer.tabMyPrayers')}
          </button>
          <button
            type="button"
            role="tab"
            id="prayer-tab-wall"
            className="sanctuary-prayer-tab"
            aria-selected={mainTab === 'wall'}
            aria-controls="prayer-panel-wall"
            onClick={() => setMainTab('wall')}
          >
            {t('prayer.tabPrayerWall')}
          </button>
        </div>

        {mainTab === 'mine' ? (
          <button type="button" className="sanctuary-button sanctuary-button-gold sanctuary-prayer-add" onClick={() => setShowAddModal(true)}>
            <Plus size={18} aria-hidden="true" />
            {t('prayer.addPrayer')}
          </button>
        ) : null}

        {mainTab === 'mine' ? (
          <section
            className="sanctuary-prayer-panel"
            id="prayer-panel-mine"
            role="tabpanel"
            aria-labelledby="prayer-tab-mine"
          >
            {loading ? (
              <p className="sanctuary-prayer-status">{t('prayer.loading')}</p>
            ) : items.length === 0 ? (
              <div className="sanctuary-prayer-card sanctuary-prayer-empty">
                <span className="sanctuary-prayer-empty-icon"><HandHeart size={20} aria-hidden="true" /></span>
                <h2>{t('prayer.prayersHeard')}</h2>
                <p>{t('prayer.emptyMySub')}</p>
              </div>
            ) : null}

            <article className="sanctuary-prayer-card sanctuary-prayer-scripture">
              <p className="sanctuary-kicker">{t('prayer.prayerForToday')}</p>
              <blockquote className="sanctuary-prayer-quote">
                {dailyVerseLoading ? t('prayer.loading') : dailyVerseText}
              </blockquote>
              <p className="sanctuary-prayer-reference">
                {dailyVerseLoading ? '' : `${t('bible.books.philippians')} 4:6`}
              </p>
            </article>

            {!loading && items.length > 0 ? (
              <ul className="sanctuary-prayer-panel" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                {items.map((row) => (
                  <li key={row.id} className="sanctuary-prayer-card sanctuary-prayer-item" data-answered={row.answered ? 'true' : 'false'}>
                    <div className="sanctuary-prayer-item-head">
                      <div className="sanctuary-prayer-status-mark">
                        {row.answered ? (
                          <span className="sanctuary-prayer-check" aria-hidden="true">
                            <Check size={15} />
                          </span>
                        ) : (
                          <span className="sanctuary-prayer-dot" aria-hidden="true" />
                        )}
                        <div className="sanctuary-prayer-status-copy">
                          <strong>{row.answered ? t('prayer.answeredBadge') : t('prayer.stillBelievingBtn')}</strong>
                          <p className="sanctuary-prayer-date">{new Date(row.created_at).toLocaleDateString(i18n.language)}</p>
                        </div>
                      </div>
                    </div>
                    <p className="sanctuary-prayer-text">{row.prayer_text}</p>
                    <div className="sanctuary-prayer-actions">
                      {!row.answered ? (
                        <>
                          <button type="button" className="sanctuary-button" onClick={onStillBelieving}>
                            {t('prayer.stillBelievingBtn')}
                          </button>
                          <button type="button" className="sanctuary-button sanctuary-button-gold" onClick={() => markAnswered(row)}>
                            {t('prayer.godAnswered')}
                          </button>
                        </>
                      ) : (
                        <button type="button" className="sanctuary-button" onClick={() => markAnswered(row)}>
                          {t('prayer.unmarkBtn')}
                        </button>
                      )}
                      {pendingDeletePrayerId === row.id ? (
                        <div className="sanctuary-prayer-confirm">
                          <button
                            type="button"
                            className="sanctuary-button sanctuary-button-danger"
                            onClick={() => deletePrayer(row)}
                            disabled={deletingPrayerId === row.id}
                          >
                            {deletingPrayerId === row.id ? t('prayer.deleting') : t('prayer.yesDelete')}
                          </button>
                          <button
                            type="button"
                            className="sanctuary-button"
                            onClick={() => setPendingDeletePrayerId(null)}
                            disabled={deletingPrayerId === row.id}
                          >
                            {t('common.cancel')}
                          </button>
                        </div>
                      ) : (
                        <button type="button" className="sanctuary-button sanctuary-prayer-delete" onClick={() => setPendingDeletePrayerId(row.id)}>
                          {t('common.delete')}
                        </button>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : (
          <section id="prayer-panel-wall" role="tabpanel" aria-labelledby="prayer-tab-wall">
            <GuidedPrayersSection />
            <PrayerWall />
          </section>
        )}
      </div>

      {showAddModal && typeof document !== 'undefined'
        ? createPortal(
            <>
              <div className="sanctuary-prayer-scrim" aria-hidden="true" onClick={() => setShowAddModal(false)} />
              <div
                className="sanctuary-prayer-sheet"
                role="dialog"
                aria-modal="true"
                aria-labelledby="sanctuary-add-prayer-title"
                onClick={(event) => event.stopPropagation()}
              >
                <h2 id="sanctuary-add-prayer-title">{t('prayer.modalTitle')}</h2>
                <p>{t('prayer.addPrayerSub')}</p>
                {dailyPrompt ? <p className="sanctuary-prayer-prompt">{dailyPrompt}</p> : null}
                <textarea
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  placeholder={t('prayer.bodyPlaceholder')}
                  autoFocus
                />
                <button
                  type="button"
                  className="sanctuary-button sanctuary-button-gold"
                  onClick={addPrayer}
                  disabled={saving || !draft.trim()}
                >
                  {saving ? t('journal.saving') : t('prayer.savePrayer')}
                </button>
                <button type="button" className="sanctuary-button" onClick={() => setShowAddModal(false)}>
                  {t('common.cancel')}
                </button>
              </div>
            </>,
            document.body,
          )
        : null}

      {toast ? (
        <div className="prayer-faithful-toast" role="status" aria-live="polite">
          <span>{toast}</span>
        </div>
      ) : null}
    </main>
  )
}
