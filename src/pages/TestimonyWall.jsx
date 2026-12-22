import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Flag, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { SHIMMER_KEYFRAMES } from '../hooks/useNameStyle'
import { supabase } from '../lib/supabase'
import { postServer } from '../utils/serverPost'
import { getAvatarBorderStyle, SUPPORTER_BORDER_KEYFRAMES } from '../utils/supporterBorder'
import { membershipNameStyle } from '../utils/membership'
import '../styles/sanctuary-testimony.css'
import { CardSkeleton } from '../components/SanctuaryPlaceholders'

const CONTENT_MAX = 300
const TESTIMONY_CATEGORIES = ['Healing', 'Salvation', 'Answered Prayer', 'Provision', 'Protection', 'All']

const timeAgo = (dateString) => {
  const now = new Date()
  const date = new Date(dateString)
  const seconds = Math.floor((now - date) / 1000)
  
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`
  return `${Math.floor(seconds / 604800)}w ago`
}

function displayAuthorName(p, t) {
  if (!p) return t('testimony.friend')
  return (p.full_name && String(p.full_name).trim()) || p.username || t('testimony.friend')
}

function categorizeTestimony(content = '') {
  const text = String(content).toLowerCase()
  if (text.includes('heal') || text.includes('healing') || text.includes('restor')) return 'Healing'
  if (text.includes('salvation') || text.includes('saved') || text.includes('jesus')) return 'Salvation'
  if (text.includes('answered') || text.includes('prayer')) return 'Answered Prayer'
  if (text.includes('provide') || text.includes('provision') || text.includes('job') || text.includes('financ')) return 'Provision'
  if (text.includes('protect') || text.includes('safe') || text.includes('safety') || text.includes('cover')) return 'Protection'
  return 'All'
}

export default function TestimonyWall() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [content, setContent] = useState('')
  const [postAnonymous, setPostAnonymous] = useState(false)
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const [reactionBusy, setReactionBusy] = useState(null)
  const [menuOpen, setMenuOpen] = useState(null)
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [editContent, setEditContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [toast, setToast] = useState(null)
  const [activeCategory, setActiveCategory] = useState('All')
  const [reportId, setReportId] = useState(null)
  const [reportReason, setReportReason] = useState('Inappropriate')
  const [reportBusy, setReportBusy] = useState(false)

  /** testimonyId -> { amen: n, love: n, ... } */
  const [countsByTestimony, setCountsByTestimony] = useState({})
  /** testimonyId -> emoji key or undefined */
  const [myReactionByTestimony, setMyReactionByTestimony] = useState({})

  const reactions = useMemo(
    () => [
      { key: 'amen', icon: '🙏', label: t('testimony.reactionAmen') },
      { key: 'love', icon: '❤️', label: t('testimony.reactionLove') },
      { key: 'fire', icon: '🔥', label: t('testimony.reactionFire') },
      { key: 'cross', icon: '✝️', label: t('testimony.reactionCross') },
    ],
    [t],
  )

  const trimmed = content.trim()
  const filteredRows = useMemo(() => {
    if (activeCategory === 'All') return rows
    return rows.filter((r) => categorizeTestimony(r.content) === activeCategory)
  }, [rows, activeCategory])

  const loadFeed = useCallback(async () => {
    if (!user?.id) return
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setError(t('testimony.offline'))
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      const { data: testimonies, error: e1 } = await supabase
        .from('testimonies')
        .select('id, user_id, content, is_anonymous, created_at')
        .order('created_at', { ascending: false })
        .limit(100)
      if (e1) throw e1
      const list = testimonies || []
      const authorIds = [
        ...new Set(list.filter((t) => !t.is_anonymous).map((t) => t.user_id).filter(Boolean)),
      ]
      let profilesById = {}
      if (authorIds.length > 0) {
        const { data: profs, error: e2 } = await supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url, supporter_tier, profile_border, name_color, legacy_cosmetics, is_founding_member')
          .in('id', authorIds)
        if (e2) throw e2
        profilesById = (profs || []).reduce((acc, row) => {
          acc[row.id] = row
          return acc
        }, {})
      }
      setRows(
        list.map((t) => ({
          ...t,
          author_profile: profilesById[t.user_id] || null,
        })),
      )

      const ids = list.map((t) => t.id)
      if (ids.length === 0) {
        setCountsByTestimony({})
        setMyReactionByTestimony({})
        return
      }
      const { data: rx, error: e3 } = await supabase
        .from('testimony_reactions')
        .select('testimony_id, emoji, user_id')
        .in('testimony_id', ids)
      if (e3) throw e3

      const counts = {}
      const mine = {}
      for (const id of ids) {
        counts[id] = { amen: 0, love: 0, fire: 0, cross: 0 }
      }
      for (const r of rx || []) {
        if (!counts[r.testimony_id]) counts[r.testimony_id] = { amen: 0, love: 0, fire: 0, cross: 0 }
        if (counts[r.testimony_id][r.emoji] != null) {
          counts[r.testimony_id][r.emoji] += 1
        }
        if (r.user_id === user.id) {
          mine[r.testimony_id] = r.emoji
        }
      }
      setCountsByTestimony(counts)
      setMyReactionByTestimony(mine)
    } catch (err) {
      console.error('TestimonyWall load:', err)
      setError(typeof navigator !== 'undefined' && !navigator.onLine ? t('testimony.offline') : t('testimony.loadError'))
      setRows([])
      setCountsByTestimony({})
      setMyReactionByTestimony({})
    } finally {
      setLoading(false)
    }
  }, [t, user?.id])

  useEffect(() => {
    void loadFeed()
  }, [loadFeed])

  const handlePost = async () => {
    if (!user?.id || posting || !trimmed) return
    setPosting(true)
    setError('')
    try {
      const { error: e } = await supabase.from('testimonies').insert({
        user_id: user.id,
        content: trimmed.slice(0, CONTENT_MAX),
        is_anonymous: postAnonymous,
      })
      if (e) throw e
      setContent('')
      setPostAnonymous(false)
      await loadFeed()
    } catch (err) {
      console.error('TestimonyWall post:', err)
      setError(t('testimony.postError'))
    } finally {
      setPosting(false)
    }
  }

  const handleDeleteTestimony = async (testimonyId) => {
    if (!user?.id) return
    
    try {
      // Delete reactions first
      await supabase
        .from('testimony_reactions')
        .delete()
        .eq('testimony_id', testimonyId)
      
      // Delete testimony
      const { error: deleteError } = await supabase
        .from('testimonies')
        .delete()
        .eq('id', testimonyId)
      
      if (deleteError) throw deleteError
      
      // Remove from UI (optimistic)
      setRows(prev => prev.filter(t => t.id !== testimonyId))
      setMenuOpen(null)
      setDeleteConfirmOpen(null)
      
      // Show toast
      setToast(t('testimony.deleteSuccess'))
      setTimeout(() => setToast(null), 3000)
    } catch (err) {
      console.error('Error deleting testimony:', err)
      setError(t('testimony.deleteError'))
    }
  }

  const handleReport = async () => {
    const testimony = rows.find((row) => row.id === reportId)
    if (!user?.id || !testimony || testimony.user_id === user.id || reportBusy) return
    setReportBusy(true)
    try {
      const { error: reportError } = await supabase.from('reports').insert({
        reported_user_id: testimony.user_id || null,
        content_type: 'testimony',
        content_id: testimony.id,
        reason: reportReason,
        reported_by: user.id,
      })
      if (reportError) throw reportError
      await postServer('/api/notify', {
        channel: 'report',
        text: [
          'New report',
          'Type: Testimony',
          `Reason: ${reportReason}`,
          `Excerpt: ${String(testimony.content || '').slice(0, 300)}`,
        ].join('\n'),
      }).catch(() => {})
      setReportId(null)
      setToast(t('testimony.reportSent'))
      setTimeout(() => setToast(null), 3000)
    } catch (err) {
      console.error('Error reporting testimony:', err)
      setError(t('testimony.reportFailed'))
    } finally {
      setReportBusy(false)
    }
  }

  const handleEditSave = async (testimonyId) => {
    if (!user?.id) return
    const trimmed = editContent.trim()
    if (!trimmed) return
    
    setSaving(true)
    try {
      const { error: updateError } = await supabase
        .from('testimonies')
        .update({ content: trimmed.slice(0, CONTENT_MAX) })
        .eq('id', testimonyId)
      
      if (updateError) throw updateError
      
      // Update local state (optimistic)
      setRows(prev => prev.map(t => 
        t.id === testimonyId ? { ...t, content: trimmed.slice(0, CONTENT_MAX) } : t
      ))
      
      // Reset edit state
      setEditingId(null)
      setEditContent('')
      setMenuOpen(null)
      
      // Show toast
      setToast(t('testimony.editSuccess'))
      setTimeout(() => setToast(null), 3000)
    } catch (err) {
      console.error('Error editing testimony:', err)
      setError(t('testimony.editError'))
    } finally {
      setSaving(false)
    }
  }

  const toggleReaction = async (testimonyId, emojiKey) => {
    if (!user?.id || reactionBusy) return
    const current = myReactionByTestimony[testimonyId]
    setReactionBusy(testimonyId)
    try {
      if (current === emojiKey) {
        const { error: dErr } = await supabase
          .from('testimony_reactions')
          .delete()
          .eq('testimony_id', testimonyId)
          .eq('user_id', user.id)
        if (dErr) throw dErr
      } else if (current) {
        const { error: uErr } = await supabase
          .from('testimony_reactions')
          .update({ emoji: emojiKey })
          .eq('testimony_id', testimonyId)
          .eq('user_id', user.id)
        if (uErr) throw uErr
      } else {
        const { error: iErr } = await supabase.from('testimony_reactions').insert({
          user_id: user.id,
          testimony_id: testimonyId,
          emoji: emojiKey,
        })
        if (iErr) throw iErr
      }
      await loadFeed()
    } catch (err) {
      console.error('TestimonyWall reaction:', err)
      setError(t('testimony.reactionError'))
    } finally {
      setReactionBusy(null)
    }
  }


  return (
    <div
      className="content-scroll content-scroll--nav-clear sanctuary-testimony"
      onClick={() => {
        if (menuOpen) {
          setMenuOpen(null)
          setDeleteConfirmOpen(null)
        }
      }}
    >
      <style>{SUPPORTER_BORDER_KEYFRAMES}{SHIMMER_KEYFRAMES}</style>
      <header className="sanctuary-testimony-hero">
        <img src="/images/sanctuary-testimony.webp" alt="" />
        <div className="sanctuary-testimony-hero-copy">
          <p className="sanctuary-testimony-kicker">{t('nav.community')}</p>
          <h1>{t('testimony.title')}</h1>
          <p className="sanctuary-testimony-lede">{t('testimony.verseQuote')}</p>
          <p className="sanctuary-testimony-ref">{t('testimony.verseRef')}</p>
        </div>
      </header>

      <div className="sanctuary-testimony-body">
        <section className="sanctuary-testimony-composer">
          <p>{t('testimony.shareYourTestimony')}</p>
          <textarea
            id="testimony-composer"
            aria-label={t('testimony.placeholder')}
            value={content}
            onChange={(event) => setContent(event.target.value.slice(0, CONTENT_MAX))}
            placeholder={t('testimony.placeholder')}
            rows={4}
            maxLength={CONTENT_MAX}
          />
          <div className="sanctuary-testimony-anon">
            <button
              type="button"
              className="sanctuary-testimony-switch"
              role="switch"
              aria-checked={postAnonymous}
              aria-label={t('testimony.postAnonymously')}
              onClick={() => setPostAnonymous((value) => !value)}
            >
              <span />
            </button>
            {t('testimony.postAnonymously')}
          </div>
          <div className="sanctuary-testimony-row">
            <span>{content.length}/{CONTENT_MAX}</span>
            <button type="button" className="sanctuary-testimony-post" onClick={handlePost} disabled={posting || !trimmed}>
              {posting ? t('testimony.posting') : t('testimony.post')}
            </button>
          </div>
        </section>

        {error ? <p className="sanctuary-testimony-status" data-kind="error" role="alert">{error}</p> : null}

        <section>
          <p className="sanctuary-testimony-kicker">{t('testimony.testimonies')}</p>
          <div className="sanctuary-testimony-filters" role="tablist" aria-label={t('testimony.testimonies')}>
            {TESTIMONY_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                aria-pressed={category === activeCategory}
                onClick={() => setActiveCategory(category)}
              >
                {category}
              </button>
            ))}
          </div>

          {loading ? (
            <CardSkeleton label={t('common.loading')} />
          ) : filteredRows.length === 0 ? (
            <div className="sanctuary-testimony-empty">
              <strong>{rows.length === 0 ? t('testimony.beFirst') : t('testimony.noTopic')}</strong>
              <p>{rows.length === 0 ? t('testimony.emptyDetail') : t('testimony.subtitle')}</p>
            </div>
          ) : (
            <div className="sanctuary-testimony-list">
              {filteredRows.map((testimony) => {
                const isAnon = Boolean(testimony.is_anonymous)
                const name = isAnon ? t('testimony.anonymousBeliever') : displayAuthorName(testimony.author_profile, t)
                const avatarUrl = isAnon ? null : testimony.author_profile?.avatar_url
                const authorTier = testimony.author_profile?.supporter_tier
                const authorBorder = testimony.author_profile?.profile_border
                const avatarBorderStyle = isAnon ? {} : getAvatarBorderStyle(authorTier, authorBorder, testimony.author_profile?.legacy_cosmetics === true)
                const counts = countsByTestimony[testimony.id] || { amen: 0, love: 0, fire: 0, cross: 0 }
                const my = myReactionByTestimony[testimony.id]
                const isOwnPost = testimony.user_id === user?.id
                const nameStyle = isAnon ? undefined : membershipNameStyle(testimony.author_profile)
                return (
                  <article key={testimony.id} className="sanctuary-testimony-card">
                    <button
                      type="button"
                      className="sanctuary-testimony-more"
                      aria-label={isOwnPost ? t('testimony.edit') : t('testimony.report')}
                      aria-expanded={menuOpen === testimony.id}
                      onClick={(event) => {
                        event.stopPropagation()
                        setMenuOpen(menuOpen === testimony.id ? null : testimony.id)
                        setDeleteConfirmOpen(null)
                      }}
                    >
                      <MoreHorizontal size={18} aria-hidden="true" />
                    </button>
                    {menuOpen === testimony.id && !isOwnPost ? (
                      <div className="sanctuary-testimony-menu" role="menu" onClick={(event) => event.stopPropagation()}>
                        <button type="button" role="menuitem" onClick={() => { setReportId(testimony.id); setReportReason('Inappropriate'); setMenuOpen(null) }}>
                          <Flag size={14} aria-hidden="true" /> {t('testimony.report')}
                        </button>
                      </div>
                    ) : null}
                    {menuOpen === testimony.id && isOwnPost ? (
                      deleteConfirmOpen === testimony.id ? (
                        <div className="sanctuary-testimony-dialog" role="dialog" aria-label={t('testimony.deleteConfirm')} onClick={(event) => event.stopPropagation()}>
                          <p>{t('testimony.deleteConfirm')}</p>
                          <button type="button" data-danger="true" onClick={() => handleDeleteTestimony(testimony.id)}>{t('testimony.deleteAction')}</button>
                          <button type="button" onClick={() => setDeleteConfirmOpen(null)}>{t('testimony.cancel')}</button>
                        </div>
                      ) : (
                        <div className="sanctuary-testimony-menu" role="menu" onClick={(event) => event.stopPropagation()}>
                          <button type="button" role="menuitem" onClick={() => { setEditingId(testimony.id); setEditContent(testimony.content); setMenuOpen(null) }}>
                            <Pencil size={14} aria-hidden="true" /> {t('testimony.edit')}
                          </button>
                          <button type="button" role="menuitem" data-danger="true" onClick={() => setDeleteConfirmOpen(testimony.id)}>
                            <Trash2 size={14} aria-hidden="true" /> {t('testimony.deleteAction')}
                          </button>
                        </div>
                      )
                    ) : null}
                    <div className="sanctuary-testimony-person">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt="" style={avatarBorderStyle} />
                      ) : (
                        <span className="sanctuary-testimony-avatar" style={avatarBorderStyle} aria-hidden="true">{(name[0] || 'A').toUpperCase()}</span>
                      )}
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div className="sanctuary-testimony-row" style={{ marginTop: 0 }}>
                          {isAnon ? (
                            <strong>{name}</strong>
                          ) : (
                            <button type="button" style={nameStyle} onClick={() => testimony.user_id && navigate(`/profile/${testimony.user_id}`)}>
                              {name}
                            </button>
                          )}
                          <span className="sanctuary-testimony-time">{timeAgo(testimony.created_at)}</span>
                        </div>
                        {editingId === testimony.id ? (
                          <div className="sanctuary-testimony-edit">
                            <textarea value={editContent} onChange={(event) => setEditContent(event.target.value.slice(0, CONTENT_MAX))} rows={4} />
                            <div className="sanctuary-testimony-row">
                              <span>{editContent.length}/{CONTENT_MAX}</span>
                              <button type="button" onClick={() => { setEditingId(null); setEditContent('') }}>{t('testimony.cancel')}</button>
                              <button type="button" data-primary="true" onClick={() => handleEditSave(testimony.id)} disabled={saving || !editContent.trim()}>
                                {saving ? t('testimony.saving') : t('testimony.save')}
                              </button>
                            </div>
                          </div>
                        ) : (
                          <p className="sanctuary-testimony-body-text">{testimony.content}</p>
                        )}
                        <div className="sanctuary-testimony-reacts">
                          {reactions.map((reaction) => {
                            const active = my === reaction.key
                            const count = counts[reaction.key] ?? 0
                            return (
                              <button
                                key={reaction.key}
                                type="button"
                                className="sanctuary-testimony-react"
                                aria-pressed={active}
                                aria-label={reaction.label}
                                disabled={!user?.id || reactionBusy === testimony.id}
                                onClick={() => toggleReaction(testimony.id, reaction.key)}
                              >
                                <span aria-hidden="true">{reaction.icon}</span>
                                {count > 0 ? <span>{count}</span> : null}
                              </button>
                            )
                          })}
                          <span className="sanctuary-testimony-tag">{categorizeTestimony(testimony.content)}</span>
                        </div>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>
      </div>

      {reportId ? (
        <div className="sanctuary-testimony-dialog sanctuary-testimony-report" role="dialog" aria-label={t('testimony.reportTitle')}>
          <p>{t('testimony.reportTitle')}</p>
          {['Inappropriate', 'Offensive', 'Spam', 'Other'].map((reason) => (
            <button key={reason} type="button" aria-pressed={reportReason === reason} onClick={() => setReportReason(reason)}>{reason}</button>
          ))}
          <button type="button" data-danger="true" onClick={handleReport} disabled={reportBusy} aria-busy={reportBusy}>{reportBusy ? t('common.loading') : t('testimony.report')}</button>
          <button type="button" onClick={() => setReportId(null)}>{t('testimony.cancel')}</button>
        </div>
      ) : null}

      {toast ? <div className="sanctuary-testimony-toast" role="status">{toast}</div> : null}
    </div>
  )
}
