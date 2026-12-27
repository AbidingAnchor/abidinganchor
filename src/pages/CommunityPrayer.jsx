import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { SHIMMER_KEYFRAMES } from '../hooks/useNameStyle'
import { membershipNameStyle } from '../utils/membership'
import { supabase } from '../lib/supabase'
import { getLocalCalendarDateKey } from '../utils/localCalendarDate'
import { userStorageKey } from '../utils/userStorage'
import { CardSkeleton } from '../components/SanctuaryPlaceholders'
import '../styles/sanctuary-tools.css'

const FILTER_CATEGORIES = ['All', 'Health', 'Family', 'Guidance', 'Praise', 'Grief', 'Protection']
const FORM_CATEGORIES = ['Health', 'Family', 'Guidance', 'Praise', 'Grief', 'Protection', 'General']



function timeAgo(iso) {
  if (!iso) return ''
  const sec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (sec < 45) return 'just now'
  if (sec < 3600) return `${Math.floor(sec / 60)}m ago`
  if (sec < 86400) return `${Math.floor(sec / 3600)}h ago`
  if (sec < 604800) return `${Math.floor(sec / 86400)}d ago`
  return new Date(iso).toLocaleDateString()
}

export default function CommunityPrayer() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('wall')
  const [filterCat, setFilterCat] = useState('All')
  const [prayers, setPrayers] = useState([])
  const [myPrayedIds, setMyPrayedIds] = useState(new Set())
  const [loading, setLoading] = useState(true)
  const [modalOpen, setModalOpen] = useState(false)
  const [formContent, setFormContent] = useState('')
  const [formCategory, setFormCategory] = useState('General')
  const [formAnonymous, setFormAnonymous] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [activeUsersCount, setActiveUsersCount] = useState(0)
  const [animatingPrayId, setAnimatingPrayId] = useState(null)
  const [prayingId, setPrayingId] = useState(null)

  const firstName = useMemo(
    () => profile?.full_name?.split(' ')[0] || user?.user_metadata?.full_name?.split(' ')[0] || '',
    [profile?.full_name, user?.user_metadata?.full_name],
  )

  const loadWall = useCallback(async () => {
    if (!user?.id) return
    try {
      let q = supabase.from('community_prayers').select('*').order('created_at', { ascending: false })
      if (filterCat !== 'All') {
        q = q.eq('category', filterCat)
      }
      const { data: rows, error } = await q
      if (error) throw error
      const wallRows = rows || []
      const authorIds = [...new Set(wallRows.map((row) => row.user_id).filter(Boolean))]
      let profilesById = {}
      if (authorIds.length > 0) {
        const { data: profileRows, error: profileError } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .in('id', authorIds)
        if (profileError) throw profileError
        profilesById = (profileRows || []).reduce((acc, row) => {
          acc[row.id] = row
          return acc
        }, {})
      }
      setPrayers(
        wallRows.map((row) => ({
          ...row,
          author_profile: profilesById[row.user_id] || null,
        })),
      )

      const ids = (rows || []).map((r) => r.id)
      if (ids.length === 0) {
        setMyPrayedIds(new Set())
        return
      }
      const { data: ints, error: e2 } = await supabase
        .from('prayer_interactions')
        .select('prayer_id')
        .eq('user_id', user.id)
        .in('prayer_id', ids)
      if (e2) throw e2
      setMyPrayedIds(new Set((ints || []).map((i) => i.prayer_id)))
    } catch {
      setPrayers([])
      setMyPrayedIds(new Set())
    }
  }, [user?.id, filterCat])

  const loadMine = useCallback(async () => {
    if (!user?.id) return
    try {
      const { data, error } = await supabase
        .from('community_prayers')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (error) throw error
      setPrayers(data || [])
    } catch {
      setPrayers([])
    }
  }, [user?.id])

  const refresh = useCallback(() => {
    if (tab === 'wall') return loadWall()
    return loadMine()
  }, [tab, loadWall, loadMine])

  const loadActiveUsersCount = useCallback(async () => {
    try {
      const today = getLocalCalendarDateKey()
      const counted = await supabase.rpc('count_profiles_active_since', { p_day: today })
      if (!counted.error && Number.isFinite(Number(counted.data))) {
        setActiveUsersCount(Number(counted.data))
        return
      }
      const { count, error } = await supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .gte('last_active_date', today)
      if (error) throw error
      setActiveUsersCount(count || 0)
    } catch {
      setActiveUsersCount(0)
    }
  }, [])

  useEffect(() => {
    let alive = true
    ;(async () => {
      setLoading(true)
      try {
        if (tab === 'wall') await loadWall()
        else await loadMine()
        await loadActiveUsersCount()
      } finally {
        if (alive) setLoading(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [tab, loadWall, loadMine, loadActiveUsersCount])

  /** Inserts into prayer_interactions (user_id + prayer_id) and bumps community_prayers.pray_count. */
  const handlePray = async (prayer) => {
    if (!user?.id) return
    const id = prayer.id
    if (myPrayedIds.has(id)) return
    const count = Math.max(0, Number(prayer.pray_count) || 0)
    setPrayingId(id)
    try {
      const { error: i1 } = await supabase.from('prayer_interactions').insert({
        user_id: user.id,
        prayer_id: id,
      })
      if (i1) throw i1
      const { error: i2 } = await supabase.rpc('increment_community_prayer_pray_count', {
        p_prayer_id: id,
      })
      if (i2) throw i2
      setMyPrayedIds((prev) => new Set(prev).add(id))
      setPrayers((prev) => prev.map((p) => (p.id === id ? { ...p, pray_count: count + 1 } : p)))
      setAnimatingPrayId(id)
      setTimeout(() => setAnimatingPrayId(null), 400)
    } catch {
      await refresh()
    } finally {
      setPrayingId(null)
    }
  }

  const submitPrayer = async () => {
    const text = formContent.trim()
    if (!text || !user?.id) return
    setSubmitting(true)
    try {
      const displayName = formAnonymous ? null : (firstName || null)
      const { error } = await supabase.from('community_prayers').insert({
        user_id: user.id,
        content: text,
        category: formCategory,
        is_anonymous: formAnonymous,
        display_name: displayName,
        pray_count: 0,
      })
      if (error) throw error
      try {
        const pk = userStorageKey(user.id, 'community-prayer-submissions')
        localStorage.setItem(pk, String(parseInt(localStorage.getItem(pk) || '0', 10) + 1))
      } catch {
        /* ignore */
      }
      setFormContent('')
      setFormCategory('General')
      setFormAnonymous(true)
      setModalOpen(false)
      await refresh()
    } catch {
      /* silent */
    } finally {
      setSubmitting(false)
    }
  }

  const deleteMine = async (id) => {
    if (!user?.id) return
    const ok = window.confirm('Remove this prayer from the wall?')
    if (!ok) return
    try {
      await supabase.from('prayer_interactions').delete().eq('prayer_id', id)
      const { error } = await supabase.from('community_prayers').delete().eq('id', id).eq('user_id', user.id)
      if (error) throw error
      await loadMine()
    } catch {
      /* silent */
    }
  }

  const displayAuthor = (p) => {
    if (p.is_anonymous) return 'Anonymous'
    const n = p.display_name?.trim()
    const profileName = p.author_profile?.username?.trim() || p.author_profile?.full_name?.trim()
    return n || profileName || 'Anonymous'
  }

  const getNameStyle = (profile) => membershipNameStyle(profile)

  return (
    <div className="content-scroll sanctuary-tool">
      <style>{SHIMMER_KEYFRAMES}</style>
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/community.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">{t('refresh.prayerKicker')}</p>
          <h1>{t('refresh.prayerTitle')}</h1>
          <p className="sanctuary-tool-lede">{t('refresh.prayerLede')}</p>
          <p className="sanctuary-tool-note">{t('refresh.prayingToday', { count: activeUsersCount })}</p>
          <Link to="/friends">{t('refresh.friendsTitle')}</Link>
        </div>
      </header>

      <div className="sanctuary-tool-chips" role="tablist">
        {[['wall', 'refresh.prayerWall'], ['mine', 'refresh.mySubmissions']].map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} aria-pressed={tab === key} onClick={() => setTab(key)}>
            {t(label)}
          </button>
        ))}
      </div>

      <div className="sanctuary-tool-chips">
        {tab === 'wall' ? FILTER_CATEGORIES.map((category) => (
          <button key={category} type="button" aria-pressed={filterCat === category} onClick={() => setFilterCat(category)}>
            {t(`refresh.cat${category}`)}
          </button>
        )) : null}
        <button type="button" data-primary="true" onClick={() => setModalOpen(true)}>{t('refresh.addPrayer')}</button>
      </div>

      {loading ? <CardSkeleton label={t('refresh.loading')} /> : null}

      {!loading && tab === 'wall' && prayers.length === 0 ? (
        <article className="sanctuary-tool-card">
          <p>{t('refresh.noPrayersCategory')}</p>
          <p className="sanctuary-tool-note">{t('refresh.beFirst')}</p>
        </article>
      ) : null}

      {!loading && tab === 'mine' && prayers.length === 0 ? (
        <article className="sanctuary-tool-card">
          <p>{t('refresh.nonePosted')}</p>
        </article>
      ) : null}

        {!loading && tab === 'wall' && (
          <div className="sanctuary-tool-stack">
            {prayers.map((p) => {
              const prayed = myPrayedIds.has(p.id)
              const cnt = Math.max(0, Number(p.pray_count) || 0)
              return (
                <article key={p.id} className="sanctuary-tool-card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        padding: '3px 10px',
                        border: '1px solid var(--sx-line)',
                        borderRadius: '999px',
                        color: 'var(--sx-champagne)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {p.category || 'General'}
                    </span>
                    <span className="sanctuary-tool-note">{timeAgo(p.created_at)}</span>
                  </div>
                  <p>{p.content}</p>
                  <button
                    type="button"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginTop: '8px', padding: 0, border: 0, background: 'transparent', minHeight: 'auto', borderRadius: 0 }}
                    onClick={() => !p.is_anonymous && p.user_id && navigate(`/profile/${p.user_id}`)}
                    disabled={p.is_anonymous || !p.user_id}
                    aria-label={p.is_anonymous ? 'Anonymous profile hidden' : `Open ${displayAuthor(p)} profile`}
                  >
                    {p.author_profile?.avatar_url && !p.is_anonymous ? (
                      <img
                        src={p.author_profile.avatar_url}
                        alt=""
                        aria-hidden
                        style={{ width: '20px', height: '20px', borderRadius: '50%', objectFit: 'cover' }}
                      />
                    ) : (
                      <span
                        aria-hidden
                        style={{
                          width: '20px',
                          height: '20px',
                          borderRadius: '50%',
                          display: 'grid',
                          placeItems: 'center',
                          background: 'color-mix(in srgb, var(--sx-gold) 18%, transparent)',
                          color: 'var(--sx-gold)',
                          fontSize: '10px',
                          fontWeight: 700,
                        }}
                      >
                        {(displayAuthor(p)?.[0] || 'A').toUpperCase()}
                      </span>
                    )}
                    <span style={getNameStyle(p.author_profile)}>{displayAuthor(p)}</span>
                  </button>
                  <p className="sanctuary-tool-note" style={{ marginTop: '8px' }}>
                    {cnt === 0 ? t('refresh.noPrayersYet') : t(cnt === 1 ? 'refresh.personPrayed' : 'refresh.peoplePrayed', { count: cnt })}
                  </p>
                  <button
                    type="button"
                    onClick={() => !prayed && handlePray(p)}
                    disabled={prayingId === p.id}
                    aria-pressed={prayed}
                    style={{
                      width: '100%',
                      marginTop: '8px',
                      transform: animatingPrayId === p.id ? 'scale(1.04)' : 'scale(1)',
                      transition: 'transform 0.15s ease-out',
                      opacity: prayingId === p.id ? 0.75 : 1,
                    }}
                  >
                    {prayed ? t('refresh.prayed') : prayingId === p.id ? t('refresh.praying') : t('refresh.pray')}
                  </button>
                </article>
              )
            })}
          </div>
        )}

        {!loading && tab === 'mine' && (
          <div className="sanctuary-tool-stack">
            {prayers.map((p) => {
              const minePrayCount = Math.max(0, Number(p.pray_count) || 0)
              return (
                <article key={p.id} className="sanctuary-tool-card">
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                    <span
                      style={{
                        display: 'inline-flex',
                        padding: '3px 10px',
                        border: '1px solid var(--sx-line)',
                        borderRadius: '999px',
                        color: 'var(--sx-champagne)',
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        letterSpacing: '0.08em',
                        textTransform: 'uppercase',
                      }}
                    >
                      {p.category || 'General'}
                    </span>
                    <span className="sanctuary-tool-note">{timeAgo(p.created_at)}</span>
                  </div>
                  <p>{p.content}</p>
                  <p className="sanctuary-tool-kicker" style={{ marginTop: '8px', marginBottom: 0 }}>{displayAuthor(p)}</p>
                  <p className="sanctuary-tool-note" style={{ marginTop: '8px' }}>
                    {minePrayCount === 0
                      ? t('refresh.noPrayersYet')
                      : t(minePrayCount === 1 ? 'refresh.personPrayed' : 'refresh.peoplePrayed', { count: minePrayCount })}
                  </p>
                  <button
                    type="button"
                    onClick={() => deleteMine(p.id)}
                    style={{ marginTop: '10px', borderColor: 'rgba(240,199,194,0.45)', color: '#f0c7c2' }}
                  >
                    {t('refresh.delete')}
                  </button>
                </article>
              )
            })}
          </div>
        )}

      {modalOpen ? (
        <div
          className="sanctuary-video-dialog"
          role="presentation"
          onClick={() => !submitting && setModalOpen(false)}
        >
          <article
            style={{ width: 'min(100%, 480px)', maxHeight: '90dvh', overflow: 'auto', padding: '20px' }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="community-prayer-modal-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="community-prayer-modal-title">Share a prayer request</h2>
            <p className="sanctuary-tool-kicker" style={{ marginTop: '16px' }}>Your prayer</p>
            <textarea
              value={formContent}
              onChange={(e) => setFormContent(e.target.value)}
              rows={5}
              placeholder="Share your heart…"
              className="sanctuary-tool-input"
            />
            <p className="sanctuary-tool-kicker" style={{ marginTop: '12px' }}>{t('refresh.category')}</p>
            <select
              value={formCategory}
              onChange={(e) => setFormCategory(e.target.value)}
              className="sanctuary-tool-input"
            >
              {FORM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {t(`refresh.cat${c}`)}
                </option>
              ))}
            </select>
            <label style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '16px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={formAnonymous}
                onChange={(e) => setFormAnonymous(e.target.checked)}
                style={{ width: '18px', height: '18px', accentColor: 'var(--sx-gold)' }}
              />
              <span className="sanctuary-tool-note">{t('refresh.postAnonymous')}{!formAnonymous && firstName ? ` (${firstName})` : ''}</span>
            </label>
            <div className="sanctuary-tool-actions" style={{ marginTop: '18px' }}>
              <button type="button" style={{ flex: 1 }} onClick={() => !submitting && setModalOpen(false)}>
                {t('refresh.cancel')}
              </button>
              <button type="submit" data-primary="true" style={{ flex: 1 }} disabled={submitting} onClick={submitPrayer}>
                {submitting ? t('refresh.posting') : t('refresh.post')}
              </button>
            </div>
          </article>
        </div>
      ) : null}
    </div>
  )
}
