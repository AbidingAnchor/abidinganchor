import { useState, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { Flag, HandHeart, Shield, Trash2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { SHIMMER_KEYFRAMES } from '../hooks/useNameStyle'
import { membershipNameStyle } from '../utils/membership'
import { supabase } from '../lib/supabase'
import { readOwnProfile } from '../lib/ownProfile'
import { postServer } from '../utils/serverPost'
import { userStorageKey } from '../utils/userStorage'

const MODERATOR_ROLES = new Set(['founder', 'admin', 'mod'])
const ROLE_STYLES = {
  founder: {
    nameColor: '#C9A84C',
    badgeLabelKey: 'prayerWall.roles.founder',
    badgeStyle: {
      background: 'rgba(201, 168, 76, 0.15)',
      border: '1px solid #C9A84C',
      color: '#C9A84C',
      borderRadius: '20px',
      padding: '2px 8px',
      fontSize: '11px',
    },
  },
  admin: {
    nameColor: '#C9A84C',
    badgeLabelKey: 'prayerWall.roles.admin',
    badgeStyle: {
      background: 'rgba(201, 168, 76, 0.15)',
      border: '1px solid #C9A84C',
      color: '#C9A84C',
      borderRadius: '20px',
      padding: '2px 8px',
      fontSize: '11px',
    },
  },
  mod: {
    nameColor: '#7EB8D4',
    badgeLabelKey: 'prayerWall.roles.mod',
    badgeStyle: {
      background: 'rgba(126, 184, 212, 0.15)',
      border: '1px solid #7EB8D4',
      color: '#7EB8D4',
      borderRadius: '20px',
      padding: '2px 8px',
      fontSize: '11px',
    },
  },
  user: {
    nameColor: '#ffffff',
    badgeLabelKey: '',
    badgeStyle: null,
  },
}

// role/is_banned/muted_until/banned_at moved off profiles into profile_moderation
// (see 20261219050000_restrict_moderation_fields.sql). role is private per-user and
// no longer readable cross-user at all, so another poster's badge is built from the
// fields that are still public (supporter_tier, is_founding_member) instead.
const RECOGNITION_BADGE_STYLE = ROLE_STYLES.founder.badgeStyle

function publicRecognition(profile) {
  if (profile?.is_founding_member) return 'Founder'
  if (profile?.supporter_tier === 'lifetime') return 'Lifetime'
  if (profile?.supporter_tier === 'monthly') return 'Supporter'
  return ''
}

export default function PrayerWall() {
  const { t } = useTranslation()
  const reportReasons = [
    t('prayerWall.reportReasons.inappropriate'),
    t('prayerWall.reportReasons.offensive'),
    t('prayerWall.reportReasons.spam'),
    t('prayerWall.reportReasons.other'),
  ]
  const muteOptions = [
    { id: '24h', label: t('prayerWall.mute.24h'), hours: 24 },
    { id: '7d', label: t('prayerWall.mute.7d'), hours: 24 * 7 },
    { id: '30d', label: t('prayerWall.mute.30d'), hours: 24 * 30 },
  ]
  const { user, profile, signOut } = useAuth()
  const navigate = useNavigate()
  const [prayers, setPrayers] = useState([])
  const [loading, setLoading] = useState(true)
  const [showShareModal, setShowShareModal] = useState(false)
  const [newPrayer, setNewPrayer] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [showToast, setShowToast] = useState(false)
  const [prayedPrayers, setPrayedPrayers] = useState(new Set())
  const [animatingPrayer, setAnimatingPrayer] = useState(null)
  const [showReportModal, setShowReportModal] = useState(false)
  const [selectedPrayer, setSelectedPrayer] = useState(null)
  const [reportReason, setReportReason] = useState('')
  const [reportSubmitting, setReportSubmitting] = useState(false)
  const [reportError, setReportError] = useState('')
  const [showReportToast, setShowReportToast] = useState(false)
  const [showModerationModal, setShowModerationModal] = useState(false)
  const [moderationTarget, setModerationTarget] = useState(null)
  const [muteDurationId, setMuteDurationId] = useState('24h')
  const [moderationError, setModerationError] = useState('')
  const [moderating, setModerating] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const CHARACTER_LIMIT = 280

  useEffect(() => {
    fetchPrayers()
  }, [])

  useEffect(() => {
    loadPrayedPrayers()
  }, [user?.id])

  useEffect(() => {
    setReportReason((current) => (reportReasons.includes(current) ? current : reportReasons[0]))
    setMuteDurationId((current) => (muteOptions.some((opt) => opt.id === current) ? current : muteOptions[0].id))
  }, [reportReasons, muteOptions])

  const prayedStorageKey = user?.id ? userStorageKey(user.id, 'prayed-prayer-ids') : null

  const loadPrayedPrayers = () => {
    if (!prayedStorageKey) {
      setPrayedPrayers(new Set())
      return
    }
    try {
      const saved = localStorage.getItem(prayedStorageKey)
      if (saved) {
        setPrayedPrayers(new Set(JSON.parse(saved)))
      } else {
        setPrayedPrayers(new Set())
      }
    } catch (error) {
      console.error('Error loading prayed prayers:', error)
    }
  }

  const savePrayedPrayers = (prayerId) => {
    if (!prayedStorageKey) return
    const updated = new Set(prayedPrayers)
    updated.add(prayerId)
    setPrayedPrayers(updated)
    localStorage.setItem(prayedStorageKey, JSON.stringify([...updated]))
  }

  const fetchPrayers = async () => {
    try {
      setLoading(true)
      const cutoffDate = new Date()
      cutoffDate.setDate(cutoffDate.getDate() - 30)
      const cutoffIso = cutoffDate.toISOString()

      const { data: prayerRows, error: prayerError } = await supabase
        .from('prayer_wall')
        .select('*')
        .gte('created_at', cutoffIso)
        .order('created_at', { ascending: false })
      if (prayerError) throw prayerError

      const prayersList = prayerRows || []
      const userIds = [...new Set(prayersList.map((row) => row.user_id).filter(Boolean))]

      let profilesById = {}
      if (userIds.length > 0) {
        const { data: profileRows, error: profileError } = await supabase
          .from('profiles')
          // role no longer lives on profiles (see 20261219050000_restrict_moderation_fields.sql)
          // -- it's private moderation info now, not readable cross-user, so other
          // posters' role badges correctly fall back to the default below.
          .select('id, username, avatar_url, supporter_tier, name_color, profile_border, legacy_cosmetics, is_founding_member')
          .in('id', userIds)
        if (profileError) throw profileError
        profilesById = (profileRows || []).reduce((acc, row) => {
          acc[row.id] = row
          return acc
        }, {})
      }

      const merged = prayersList.map((row) => ({
        ...row,
        profiles: profilesById[row.user_id]
          ? {
              username: profilesById[row.user_id].username || t('prayerWall.anonymous'),
              avatar_url: profilesById[row.user_id].avatar_url || null,
              supporter_tier: profilesById[row.user_id].supporter_tier || 'free',
              name_color: profilesById[row.user_id].name_color || null,
              profile_border: profilesById[row.user_id].profile_border || 'none',
              legacy_cosmetics: profilesById[row.user_id].legacy_cosmetics === true,
              is_founding_member: profilesById[row.user_id].is_founding_member === true,
            }
          : {
              username: t('prayerWall.anonymous'),
              avatar_url: null,
              supporter_tier: 'free',
              is_founding_member: false,
            },
      }))

      setPrayers(merged)
    } catch (error) {
      console.error('Error fetching prayers:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleRemovePrayer = async (prayerId) => {
    const currentRole = (profile?.role || '').toLowerCase()
    if (!profile?.is_admin && !MODERATOR_ROLES.has(currentRole)) return
    if (!prayerId) return

    try {
      const { error } = await supabase
        .from('prayer_wall')
        .delete()
        .eq('id', prayerId)
      if (error) throw error
      setPrayers((prev) => prev.filter((p) => p.id !== prayerId))
    } catch (error) {
      console.error('Error removing prayer:', error)
    }
  }

  const handlePraying = async (prayerId) => {
    // Check if already prayed for this prayer
    if (prayedPrayers.has(prayerId)) return
    
    try {
      // Trigger animation
      setAnimatingPrayer(prayerId)
      setTimeout(() => setAnimatingPrayer(null), 600)
      
      // Increment count locally immediately for responsive feel
      setPrayers(prev => prev.map(p => 
        p.id === prayerId 
          ? { ...p, praying_count: (p.praying_count || 0) + 1 }
          : p
      ))
      
      // Save to localStorage
      savePrayedPrayers(prayerId)
      
      const { error } = await supabase.rpc('increment_prayer_wall_praying_count', {
        p_prayer_id: prayerId,
      })
      
      if (error) {
        console.error('Error updating praying count:', error)
        // Revert local change if Supabase fails
        setPrayers(prev => prev.map(p => 
          p.id === prayerId 
            ? { ...p, praying_count: Math.max(0, (p.praying_count || 0) - 1) }
            : p
        ))
      }
    } catch (error) {
      console.error('Error updating praying count:', error)
    }
  }

  const handleSubmitPrayer = async () => {
    if (!newPrayer.trim() || !user?.id) return
    
    try {
      setSubmitError('')
      const { data: statusProfile, error: statusError } = await readOwnProfile(user.id, [
        'is_banned',
        'muted_until',
      ])
      if (statusError) throw statusError

      const isBanned = Boolean(statusProfile?.is_banned)
      const mutedUntilRaw = statusProfile?.muted_until
      const mutedUntil = mutedUntilRaw ? new Date(mutedUntilRaw) : null
      const isMutedActive = mutedUntil && mutedUntil.getTime() > Date.now()

      if (isBanned) {
        setSubmitError(t('prayerWall.errors.banned'))
        return
      }

      if (isMutedActive) {
        setSubmitError(t('prayerWall.errors.mutedUntil', { until: mutedUntil.toLocaleString() }))
        return
      }

      setSubmitting(true)
      const { data, error } = await supabase
        .from('prayer_wall')
        .insert({
          content: newPrayer.trim(),
          user_id: user.id,
          is_anonymous: true,
          praying_count: 0,
        })
        .select()
        .single()
      
      if (error) throw error
      
      // Add new prayer to top of list without page reload
      const prayerWithProfile = {
        ...data,
        profiles: {
          username: profile?.username || profile?.full_name || user?.user_metadata?.full_name || t('prayerWall.anonymous'),
          avatar_url: profile?.avatar_url || null,
          supporter_tier: profile?.supporter_tier || 'free',
          name_color: profile?.name_color || null,
          profile_border: profile?.profile_border || 'none',
          legacy_cosmetics: profile?.legacy_cosmetics === true,
          is_founding_member: profile?.is_founding_member === true,
        },
      }
      setPrayers(prev => [prayerWithProfile, ...prev])
      setNewPrayer('')
      setShowShareModal(false)
      
      // Show toast notification
      setShowToast(true)
      setTimeout(() => setShowToast(false), 3000)
    } catch (error) {
      console.error('Error submitting prayer:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const openReportModal = (prayer) => {
    setSelectedPrayer(prayer)
    setReportReason(reportReasons[0])
    setReportError('')
    setShowReportModal(true)
  }

  const closeReportModal = () => {
    setShowReportModal(false)
    setSelectedPrayer(null)
    setReportReason(reportReasons[0])
    setReportError('')
  }

  const openModerationModal = (prayer) => {
    setModerationTarget(prayer)
    setMuteDurationId(muteOptions[0].id)
    setModerationError('')
    setShowModerationModal(true)
  }

  const closeModerationModal = () => {
    setShowModerationModal(false)
    setModerationTarget(null)
    setModerationError('')
    setModerating(false)
  }

  const handleMuteUser = async () => {
    const targetUserId = moderationTarget?.user_id
    if (!targetUserId || moderating) return
    const selectedOption = muteOptions.find((opt) => opt.id === muteDurationId) || muteOptions[0]
    const mutedUntilIso = new Date(Date.now() + selectedOption.hours * 60 * 60 * 1000).toISOString()

    try {
      setModerating(true)
      setModerationError('')
      const { error } = await supabase.rpc('moderate_mute_user', {
        target: targetUserId,
        until_at: mutedUntilIso,
      })
      if (error) throw error
      closeModerationModal()
    } catch (error) {
      console.error('Error muting user:', error)
      setModerationError(t('prayerWall.errors.muteFailed'))
      setModerating(false)
    }
  }

  const handleBanUser = async () => {
    const targetUserId = moderationTarget?.user_id
    if (!targetUserId || moderating) return

    try {
      setModerating(true)
      setModerationError('')
      const { error } = await supabase.rpc('moderate_ban_user', {
        target: targetUserId,
      })
      if (error) throw error
      if (targetUserId === user?.id) {
        await signOut()
      }
      closeModerationModal()
    } catch (error) {
      console.error('Error banning user:', error)
      setModerationError(t('prayerWall.errors.banFailed'))
      setModerating(false)
    }
  }

  const handleSubmitReport = async () => {
    if (!user?.id || !selectedPrayer?.id || reportSubmitting) return
    const timestamp = new Date().toISOString()

    try {
      setReportSubmitting(true)
      setReportError('')

      const { error } = await supabase.from('reports').insert({
        reported_user_id: selectedPrayer.user_id || null,
        content_type: 'prayer_wall_post',
        content_id: selectedPrayer.id,
        reason: reportReason,
        reported_by: user.id,
        created_at: timestamp,
      })
      if (error) throw error

      const reporterName =
        profile?.username ||
        profile?.full_name ||
        user?.user_metadata?.full_name ||
        user?.email ||
        t('prayerWall.unknownUser')
      const message = [
        'New report',
        'Type: Prayer Wall Post',
        `Reported by: ${reporterName}`,
        `Reason: ${reportReason}`,
        `Content: ${String(selectedPrayer.content || '').slice(0, 500)}`,
        `Time: ${timestamp}`,
      ].join('\n')
      try {
        await postServer('/api/notify', { channel: 'report', text: message })
      } catch (webhookError) {
        console.error('Report notice error:', webhookError)
      }

      closeReportModal()
      setShowReportToast(true)
      setTimeout(() => setShowReportToast(false), 3000)
    } catch (error) {
      console.error('Error submitting report:', error)
      setReportError(t('prayerWall.errors.reportFailed'))
    } finally {
      setReportSubmitting(false)
    }
  }

  const getPosterMeta = (prayer) => {
    // No role here — another poster's role is private moderation info and isn't
    // selected above. Recognition is built from public supporter/founder fields.
    const recognition = publicRecognition(prayer?.profiles)
    let nameStyle = { color: ROLE_STYLES.user.nameColor }
    if (prayer?.profiles?.legacy_cosmetics) {
      nameStyle = membershipNameStyle(prayer.profiles, { fallback: ROLE_STYLES.user.nameColor })
    }

    return {
      name: prayer?.profiles?.username || t('prayerWall.anonymous'),
      nameColor: ROLE_STYLES.user.nameColor,
      nameStyle,
      badgeLabel: recognition,
      badgeStyle: recognition ? RECOGNITION_BADGE_STYLE : null,
      avatarUrl: prayer?.profiles?.avatar_url || null,
      userId: prayer?.user_id || null,
    }
  }

  const canModeratePrayers = Boolean(profile?.is_admin) || MODERATOR_ROLES.has((profile?.role || '').toLowerCase())
  const canBanUsers = Boolean(profile?.is_admin) || new Set(['founder', 'admin']).has((profile?.role || '').toLowerCase())

  return (
    <div className="sanctuary-wall">
      <style>{SHIMMER_KEYFRAMES}</style>
      <p className="sanctuary-kicker">{t('prayerWall.title')}</p>
      <p className="sanctuary-wall-subtitle">{t('prayerWall.subtitle')}</p>

      <button
        type="button"
        className="sanctuary-button sanctuary-button-gold sanctuary-wall-share sanctuary-prayer-add"
        onClick={() => {
          setSubmitError('')
          setShowShareModal(true)
        }}
      >
        {t('prayerWall.shareRequest')}
      </button>

      <p className="sanctuary-kicker">{t('prayerWall.someoneIsPraying')}</p>

      {/* Prayer Cards List */}
      {loading ? (
        <p className="sanctuary-prayer-status">{t('prayer.loading')}</p>
      ) : prayers.length > 0 ? (
        <div className="sanctuary-wall-list">
          {prayers.map((prayer) => {
            const poster = getPosterMeta(prayer)
            return (
            <article key={prayer.id} className="sanctuary-wall-card">
              <div className="sanctuary-wall-card-top">
                <p className="sanctuary-kicker" style={{ margin: 0 }}>{t('prayerWall.someoneIsPraying')}</p>
                <div className="sanctuary-wall-tools">
                  <button
                    type="button"
                    className="sanctuary-icon-button"
                    onClick={() => openReportModal(prayer)}
                    aria-label={t('prayer.report')}
                  >
                    <Flag size={16} aria-hidden="true" />
                  </button>
                  {canModeratePrayers ? (
                    <button
                      type="button"
                      className="sanctuary-icon-button"
                      onClick={() => openModerationModal(prayer)}
                      aria-label="Moderate user"
                    >
                      <Shield size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
              <div className="sanctuary-wall-person" style={{ marginTop: 0 }}>
                {poster.badgeLabel ? (
                  <span style={poster.badgeStyle}>
                    {poster.badgeLabel}
                  </span>
                ) : null}
                <button
                  type="button"
                  onClick={() => poster.userId && navigate(`/profile/${poster.userId}`)}
                  className="sanctuary-wall-person"
                  aria-label={`Open ${poster.name}'s profile`}
                >
                  {poster.avatarUrl ? (
                    <img src={poster.avatarUrl} alt="" aria-hidden className="sanctuary-wall-avatar" />
                  ) : (
                    <span aria-hidden className="sanctuary-wall-avatar-fallback">
                      {(poster.name?.[0] || 'A').toUpperCase()}
                    </span>
                  )}
                  <p className="sanctuary-wall-name" style={poster.nameStyle}>
                    {poster.name}
                  </p>
                </button>
              </div>
              <p className="sanctuary-wall-body">{prayer.content}</p>
              <div className="sanctuary-wall-card-foot">
                <p className="sanctuary-wall-meta">
                  {t('prayerWall.peopleArePraying', { count: prayer.praying_count || 0 })}
                </p>
                <div className="sanctuary-wall-tools">
                  {canModeratePrayers ? (
                    <button
                      type="button"
                      className="sanctuary-icon-button"
                      onClick={() => handleRemovePrayer(prayer.id)}
                      aria-label={t('prayerWall.remove')}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => handlePraying(prayer.id)}
                    disabled={prayedPrayers.has(prayer.id)}
                    className={prayedPrayers.has(prayer.id) ? 'sanctuary-button sanctuary-button-gold' : 'sanctuary-button'}
                    style={animatingPrayer === prayer.id ? { animation: 'prayerPulse 0.6s ease-out' } : undefined}
                  >
                    <HandHeart size={15} aria-hidden="true" />
                    {prayedPrayers.has(prayer.id) ? t('prayer.prayed') : t('prayer.prayForThis')}
                  </button>
                </div>
              </div>
            </article>
            )
          })}
        </div>
      ) : (
        <div className="sanctuary-prayer-card sanctuary-prayer-empty">
          <p>{t('prayerWall.empty')}</p>
        </div>
      )}

      {/* Share Prayer Modal */}
      {showShareModal && typeof document !== 'undefined'
        ? createPortal(
          <>
            <div
              className="sanctuary-prayer-scrim"
              aria-hidden="true"
              onClick={() => {
                setShowShareModal(false)
                setNewPrayer('')
                setSubmitError('')
              }}
            />
            <div
              role="dialog"
              aria-modal="true"
              className="sanctuary-prayer-sheet"
              onClick={(e) => e.stopPropagation()}
            >
            <h2>{t('prayerWall.shareRequest')}</h2>
            <p>{t('prayer.prayerPlaceholder')}</p>
            <textarea
              value={newPrayer}
              onChange={(e) => {
                if (e.target.value.length <= CHARACTER_LIMIT) {
                  setNewPrayer(e.target.value)
                }
              }}
              placeholder={t('prayer.prayerPlaceholder')}
            />
            <p className="sanctuary-prayer-hint">{newPrayer.length}/{CHARACTER_LIMIT}</p>
            <button
              type="button"
              onClick={handleSubmitPrayer}
              disabled={!newPrayer.trim() || submitting}
              className="sanctuary-button sanctuary-button-gold"
            >
              {submitting ? t('prayer.praying') : t('prayer.savePrayer')}
            </button>
            {submitError ? (
              <p className="sanctuary-prayer-error">{submitError}</p>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setShowShareModal(false)
                setNewPrayer('')
                setSubmitError('')
              }}
              className="sanctuary-button"
            >
              {t('common.cancel')}
            </button>
            </div>
          </>,
          document.body,
        )
        : null}

      {/* Report Modal */}
      {showReportModal && typeof document !== 'undefined'
        ? createPortal(
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.5)',
                zIndex: 10050,
              }}
              onClick={closeReportModal}
            />
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="sanctuary-prayer-sheet"
              style={{
                position: 'fixed',
                left: '50%',
                bottom: '80px',
                transform: 'translateX(-50%)',
                zIndex: 10051,
                maxHeight: 'calc(100vh - 120px)',
                overflowY: 'auto',
                background: 'rgba(10, 15, 40, 0.97)',
              }}
            >
            <h2 className="text-gold-accent text-lg font-bold mb-2 text-center">
              Report Prayer Post
            </h2>
            <p className="text-white/60 text-sm text-center mb-4">
              Select a reason for reporting this content.
            </p>
            <div className="space-y-2 mb-4">
              {reportReasons.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => setReportReason(reason)}
                  className="sanctuary-choice"
                  aria-pressed={reportReason === reason}
                >
                  {reason}
                </button>
              ))}
            </div>
            {reportError ? (
              <p className="text-xs text-red-300 mb-3">{reportError}</p>
            ) : null}
            <button
              type="button"
              onClick={handleSubmitReport}
              disabled={reportSubmitting || !user?.id}
              className="sanctuary-button sanctuary-button-gold"
            >
              {reportSubmitting ? 'Submitting…' : 'Submit Report'}
            </button>
            <button
              type="button"
              onClick={closeReportModal}
              className="w-full mt-3 text-white/50 text-sm py-2 hover:text-white/70 transition-colors border border-transparent hover:border-white/10 rounded-lg"
            >
              Cancel
            </button>
            </div>
          </>,
          document.body,
        )
        : null}

      {/* Moderation Modal */}
      {showModerationModal && typeof document !== 'undefined'
        ? createPortal(
          <>
            <div
              aria-hidden="true"
              style={{
                position: 'fixed',
                inset: 0,
                background: 'rgba(0, 0, 0, 0.5)',
                zIndex: 10050,
              }}
              onClick={closeModerationModal}
            />
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
              className="sanctuary-prayer-sheet"
              style={{
                position: 'fixed',
                top: '50%',
                left: '50%',
                transform: 'translate(-50%, -50%)',
                zIndex: 10051,
                width: 'min(90vw, 390px)',
                maxHeight: '85vh',
                overflowY: 'auto',
                background: 'rgba(10, 15, 40, 0.97)',
              }}
            >
              <h2 className="text-gold-accent text-lg font-bold mb-2 text-center">
                Moderate User
              </h2>
              <p className="text-white/70 text-sm text-center mb-4">
                {moderationTarget?.profiles?.username || 'This user'}
              </p>

              <p className="text-white/70 text-xs mb-2">Mute duration</p>
              <div className="space-y-2 mb-4">
                {muteOptions.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMuteDurationId(opt.id)}
                    className="sanctuary-choice"
                    aria-pressed={muteDurationId === opt.id}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {moderationError ? <p className="text-xs text-red-300 mb-3">{moderationError}</p> : null}

              <button
                type="button"
                onClick={handleMuteUser}
                disabled={moderating}
                className="sanctuary-button sanctuary-button-gold"
              >
                {moderating ? 'Applying…' : 'Mute'}
              </button>

              {canBanUsers ? (
                <button
                  type="button"
                  onClick={handleBanUser}
                  disabled={moderating}
                  className="w-full mt-3 rounded-xl border border-red-300/60 py-2 text-sm text-red-200 hover:bg-red-500/10 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Ban
                </button>
              ) : null}

              <button
                type="button"
                onClick={closeModerationModal}
                className="w-full mt-3 text-white/50 text-sm py-2 hover:text-white/70 transition-colors border border-transparent hover:border-white/10 rounded-lg"
              >
                Cancel
              </button>
            </div>
          </>,
          document.body,
        )
        : null}

      {/* Toast Notification */}
      {showToast && (
        <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-50">
          <div className="glass px-6 py-3 rounded-full border border-[#D4A843]/50 bg-[#D4A843]/20">
            <p className="text-gold-accent text-sm font-semibold">
              Your prayer has been lifted up
            </p>
          </div>
        </div>
      )}
      {showReportToast && (
        <div className="fixed top-24 left-1/2 transform -translate-x-1/2 z-50">
          <div className="glass px-6 py-3 rounded-full border border-[#D4A843]/50 bg-[#D4A843]/20">
            <p className="text-gold-accent text-sm font-semibold">
              Report submitted. Thank you.
            </p>
          </div>
        </div>
      )}
    </div>
  )
}
