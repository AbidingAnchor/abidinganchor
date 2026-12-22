import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import {
  Bookmark, BookOpen, Flag, HandHeart, MessagesSquare, ScrollText, UsersRound,
} from 'lucide-react'
import SanctuaryBackButton from '../components/SanctuaryBackButton'
import { CardSkeleton } from '../components/SanctuaryPlaceholders'
import { useAuth } from '../context/AuthContext'
import { useFellowship } from '../context/FellowshipContext'
import { dailyVerses } from '../data/dailyVerses'
import {
  byNewest, containsPrivateContact, DISCUSSION_CATEGORIES, ENCOURAGEMENTS,
  passageForDate, shareSearch,
} from '../lib/communityHub'
import { supabase } from '../lib/supabase'
import '../styles/sanctuary-community.css'

const SECTIONS = [
  ['scripture', BookOpen],
  ['prayer', HandHeart],
  ['bible_study', BookOpen],
  ['faith', MessagesSquare],
  ['testimonies', ScrollText],
  ['groups', UsersRound],
  ['people', UsersRound],
  ['saved', Bookmark],
  ['activity', MessagesSquare],
]

const REPORT_REASONS = ['inappropriate', 'spam', 'harassment']
const REVIEW_STATUSES = ['reviewed', 'actioned', 'dismissed', 'open']

function authorName(row, t) {
  if (row.anonymous) return t('communityHub.anonymousMember')
  return row.author_label || t('communityHub.anonymousMember')
}

export default function CommunityHub() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { user, profile } = useAuth()
  const { fellowships, selectFellowship } = useFellowship()
  const [params] = useSearchParams()
  const shared = useMemo(() => shareSearch(params), [params])
  const passage = useMemo(() => passageForDate(new Date(), dailyVerses), [])
  const [section, setSection] = useState(shared.section)
  const [category, setCategory] = useState(DISCUSSION_CATEGORIES.includes(shared.section) ? shared.section : 'scripture')
  const [body, setBody] = useState('')
  const [scriptureRef, setScriptureRef] = useState(shared.ref)
  const [scriptureText, setScriptureText] = useState(shared.text)
  const [rows, setRows] = useState([])
  const [replies, setReplies] = useState([])
  const [openId, setOpenId] = useState(null)
  const [replyBody, setReplyBody] = useState('')
  const [encouragements, setEncouragements] = useState({})
  const [savedKeys, setSavedKeys] = useState(() => new Set())
  const [loading, setLoading] = useState(false)
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reports, setReports] = useState([])
  const [reportTarget, setReportTarget] = useState(null)
  const [composerOpen, setComposerOpen] = useState(false)
  const isAdmin = Boolean(profile?.is_admin)
  const discussionCategories = useMemo(() => {
    if (section === 'faith') return ['faith', 'reflection', 'question']
    if (DISCUSSION_CATEGORIES.includes(section)) return [section]
    return null
  }, [section])

  const load = useCallback(async () => {
    if (!user?.id) {
      setRows([])
      setLoading(false)
      return
    }
    setLoading(true)
    setError('')
    try {
      if (section === 'home' || section === 'activity') {
        const { data, error: activityError } = await supabase.rpc('list_community_activity', { p_limit: 30 })
        if (activityError) throw activityError
        const activityRows = byNewest(data || [])
        const postIds = activityRows.filter((row) => row.subject_type === 'community_post').map((row) => row.subject_id)
        if (postIds.length) {
          const { data: reactionRows } = await supabase
            .from('community_encouragements')
            .select('post_id, user_id, kind')
            .in('post_id', postIds)
          setEncouragements((reactionRows || []).reduce((acc, row) => {
            acc[row.post_id] = acc[row.post_id] || { amen: 0, praying: 0, encourage: 0, mine: null }
            acc[row.post_id][row.kind] += 1
            if (row.user_id === user.id) acc[row.post_id].mine = row.kind
            return acc
          }, {}))
        }
        setRows(activityRows)
      } else if (section === 'saved') {
        const { data, error: savedError } = await supabase.rpc('list_my_saves')
        if (savedError) throw savedError
        setRows(data || [])
      } else if (section === 'prayer') {
        const { data, error: prayerError } = await supabase
          .from('prayer_wall')
          .select('id, content, created_at, is_anonymous, user_id')
          .order('created_at', { ascending: false })
          .limit(30)
        if (prayerError) throw prayerError
        const ids = [...new Set((data || []).filter((row) => !row.is_anonymous).map((row) => row.user_id))]
        let names = {}
        if (ids.length) {
          const { data: profiles } = await supabase.from('profiles').select('id, display_name, username').in('id', ids)
          names = Object.fromEntries((profiles || []).map((item) => [item.id, item.display_name || item.username || '']))
        }
        setRows((data || []).map((row) => ({
          subject_type: 'prayer_wall',
          subject_id: row.id,
          category: 'prayer',
          excerpt: row.content,
          created_at: row.created_at,
          anonymous: row.is_anonymous,
          author_label: row.is_anonymous ? null : names[row.user_id],
        })))
      } else if (section === 'testimonies') {
        const { data, error: testimonyError } = await supabase
          .from('testimonies')
          .select('id, content, created_at, is_anonymous, user_id')
          .order('created_at', { ascending: false })
          .limit(30)
        if (testimonyError) throw testimonyError
        const ids = [...new Set((data || []).filter((row) => !row.is_anonymous).map((row) => row.user_id))]
        let names = {}
        if (ids.length) {
          const { data: profiles } = await supabase.from('profiles').select('id, display_name, username').in('id', ids)
          names = Object.fromEntries((profiles || []).map((item) => [item.id, item.display_name || item.username || '']))
        }
        setRows((data || []).map((row) => ({
          subject_type: 'testimony',
          subject_id: row.id,
          category: 'testimony',
          excerpt: row.content,
          created_at: row.created_at,
          anonymous: row.is_anonymous,
          author_label: row.is_anonymous ? null : names[row.user_id],
        })))
      } else if (discussionCategories) {
        const { data, error: postError } = await supabase
          .from('community_posts')
          .select('id, user_id, category, body, scripture_ref, scripture_text, created_at')
          .in('category', discussionCategories)
          .order('created_at', { ascending: false })
          .limit(40)
        if (postError) throw postError
        const ids = [...new Set((data || []).map((row) => row.user_id))]
        let names = {}
        if (ids.length) {
          const { data: profiles } = await supabase.from('profiles').select('id, display_name, username').in('id', ids)
          names = Object.fromEntries((profiles || []).map((item) => [item.id, item.display_name || item.username || '']))
        }
        const postIds = (data || []).map((row) => row.id)
        let reactionMap = {}
        if (postIds.length) {
          const { data: reactionRows } = await supabase
            .from('community_encouragements')
            .select('post_id, user_id, kind')
            .in('post_id', postIds)
          reactionMap = (reactionRows || []).reduce((acc, row) => {
            acc[row.post_id] = acc[row.post_id] || { amen: 0, praying: 0, encourage: 0, mine: null }
            acc[row.post_id][row.kind] += 1
            if (row.user_id === user.id) acc[row.post_id].mine = row.kind
            return acc
          }, {})
        }
        setEncouragements(reactionMap)
        setRows(byNewest((data || []).map((row) => ({
          subject_type: 'community_post',
          subject_id: row.id,
          category: row.category,
          excerpt: row.body,
          scripture_ref: row.scripture_ref,
          scripture_text: row.scripture_text,
          created_at: row.created_at,
          author_label: names[row.user_id],
          anonymous: false,
        }))))
      } else if (section === 'reports' && isAdmin) {
        const { data, error: reportError } = await supabase.rpc('list_reports_for_review')
        if (reportError) throw reportError
        setReports(data || [])
        setRows([])
      } else {
        setRows([])
      }
      const { data: saves } = await supabase.from('community_saves').select('subject_type, subject_id').eq('user_id', user.id)
      setSavedKeys(new Set((saves || []).map((row) => `${row.subject_type}:${row.subject_id}`)))
    } catch (err) {
      setError(err.message || t('communityHub.error'))
    } finally {
      setLoading(false)
    }
  }, [discussionCategories, isAdmin, section, t, user?.id])

  useEffect(() => {
    setSection(shared.section)
    if (DISCUSSION_CATEGORIES.includes(shared.section)) setCategory(shared.section)
    if (shared.ref) setScriptureRef(shared.ref)
    if (shared.text) setScriptureText(shared.text)
  }, [shared])

  useEffect(() => {
    load()
  }, [load])

  const publish = async () => {
    if (!user?.id || posting) return
    const text = body.trim()
    if (!text) return
    if (containsPrivateContact(text) || containsPrivateContact(scriptureText)) {
      setError(t('communityHub.emailBlocked'))
      return
    }
    setPosting(true)
    setError('')
    const { error: insertError } = await supabase.from('community_posts').insert({
      user_id: user.id,
      category,
      body: text,
      scripture_ref: scriptureRef.trim() || null,
      scripture_text: scriptureText.trim() || null,
    })
    setPosting(false)
    if (insertError) {
      setError(insertError.message)
      return false
    }
    setBody('')
    setNotice(t('communityHub.posted'))
    if (!discussionCategories?.includes(category)) setSection(category === 'reflection' || category === 'question' ? 'faith' : category)
    else load()
    return true
  }

  const encourage = async (postId, kind) => {
    if (!user?.id) return
    const mine = encouragements[postId]?.mine
    if (mine) {
      await supabase.from('community_encouragements').delete().eq('post_id', postId).eq('user_id', user.id)
    }
    if (mine !== kind) {
      await supabase.from('community_encouragements').insert({ post_id: postId, user_id: user.id, kind })
    }
    load()
  }

  const toggleSave = async (row) => {
    if (!user?.id) return
    const key = `${row.subject_type}:${row.subject_id}`
    if (savedKeys.has(key)) {
      await supabase.from('community_saves').delete().eq('user_id', user.id).eq('subject_type', row.subject_type).eq('subject_id', row.subject_id)
    } else {
      await supabase.from('community_saves').insert({ user_id: user.id, subject_type: row.subject_type, subject_id: row.subject_id })
    }
    load()
  }

  const openReplies = async (row) => {
    if (row.subject_type === 'fellowship_post') return
    setOpenId(row.subject_id)
    const { data } = await supabase
      .from('community_replies')
      .select('id, body, created_at, parent_id, user_id')
      .eq('subject_type', row.subject_type)
      .eq('subject_id', row.subject_id)
      .order('created_at', { ascending: true })
    const ids = [...new Set((data || []).map((item) => item.user_id))]
    let names = {}
    if (ids.length) {
      const { data: profiles } = await supabase.from('profiles').select('id, display_name, username').in('id', ids)
      names = Object.fromEntries((profiles || []).map((item) => [item.id, item.display_name || item.username || '']))
    }
    setReplies((data || []).map((item) => ({ ...item, author_label: names[item.user_id] })))
  }

  const sendReply = async (row, parentId = null) => {
    if (!user?.id || !replyBody.trim()) return
    if (containsPrivateContact(replyBody)) {
      setError(t('communityHub.emailBlocked'))
      return
    }
    const { error: replyError } = await supabase.from('community_replies').insert({
      user_id: user.id,
      subject_type: row.subject_type,
      subject_id: row.subject_id,
      parent_id: parentId,
      body: replyBody.trim(),
    })
    if (replyError) {
      setError(replyError.message)
      return
    }
    setReplyBody('')
    openReplies(row)
  }

  const report = async (row, reason) => {
    if (!user?.id) return
    const { error: reportError } = await supabase.from('reports').insert({
      content_type: row.subject_type,
      content_id: row.subject_id,
      reason,
      reported_by: user.id,
    })
    setReportTarget(null)
    setNotice(reportError ? reportError.message : t('communityHub.reportSent'))
  }

  const review = async (id, status) => {
    const { error: reviewError } = await supabase.rpc('review_report', { p_id: id, p_status: status, p_note: '' })
    setNotice(reviewError ? reviewError.message : t('communityHub.reviewed'))
    load()
  }

  const showComposer = Boolean(user?.id) && composerOpen

  return (
    <div className="content-scroll content-scroll--nav-clear sanctuary-community">
      <div className="sanctuary-community-column">
        <div className="sanctuary-community-top">
          {section !== 'home' ? <SanctuaryBackButton onClick={() => setSection('home')} /> : <SanctuaryBackButton to="/" />}
          <p className="sanctuary-community-kicker">{t('nav.community')}</p>
        </div>
        <h1>{t('communityHub.title')}</h1>
        <p className="sanctuary-community-lede">{t('communityHub.lede')}</p>
        <p className="sanctuary-community-note">{t('communityHub.noRanking')}</p>

        {section === 'home' && passage ? (
          <article className="sanctuary-community-passage">
            <p className="sanctuary-community-kicker">{t('communityHub.dailyPassage')}</p>
            <p>{passage.text}</p>
            <cite>{passage.ref}</cite>
            <div className="sanctuary-community-actions">
              <button type="button" onClick={() => { setSection('scripture'); setCategory('scripture'); setScriptureRef(passage.ref); setScriptureText(passage.text); setComposerOpen(true) }}>
                {t('communityHub.discussPassage')}
              </button>
            </div>
          </article>
        ) : null}

        {section === 'home' ? (
          <div className="sanctuary-community-grid">
            {SECTIONS.map(([id, Icon]) => (
              <button key={id} type="button" onClick={() => setSection(id)}>
                <Icon size={18} aria-hidden="true" />
                <strong>{t(`communityHub.sections.${id}`)}</strong>
              </button>
            ))}
            {isAdmin ? (
              <button type="button" onClick={() => setSection('reports')}>
                <Flag size={18} aria-hidden="true" />
                <span>
                  <strong>{t('communityHub.sections.reports')}</strong>
                  <span>{t('communityHub.reviewHint')}</span>
                </span>
              </button>
            ) : null}
          </div>
        ) : null}

        {user?.id && section !== 'reports' ? (
          <div className="sanctuary-community-actions">
            <button type="button" className="sanctuary-button-gold" onClick={() => setComposerOpen(true)}>{t('communityHub.createPost', { defaultValue: 'Create post' })}</button>
          </div>
        ) : null}

        {section === 'home' ? <h2 className="sanctuary-community-kicker">{t('communityHub.sections.activity')}</h2> : null}

        {showComposer ? createPortal(
          <div className="sanctuary-community-scrim" onClick={() => setComposerOpen(false)}>
          <form className="sanctuary-community-composer" role="dialog" aria-modal="true" aria-label={t('communityHub.share')} onClick={(event) => event.stopPropagation()} onSubmit={async (event) => { event.preventDefault(); if (await publish()) setComposerOpen(false) }}>
            <label>
              {t('communityHub.share')}
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {DISCUSSION_CATEGORIES.map((id) => (
                  <option key={id} value={id}>{t(`communityHub.category.${id}`)}</option>
                ))}
              </select>
            </label>
            {category === 'scripture' || scriptureRef ? (
              <>
                <label>
                  {t('communityHub.scriptureRef')}
                  <input value={scriptureRef} onChange={(event) => setScriptureRef(event.target.value.slice(0, 80))} />
                </label>
                <p>{scriptureText}</p>
              </>
            ) : null}
            <textarea
              aria-label={t('communityHub.placeholder')}
              value={body}
              onChange={(event) => setBody(event.target.value.slice(0, 2000))}
              placeholder={t('communityHub.placeholder')}
              rows={4}
            />
            <div className="sanctuary-community-actions">
              <button type="button" onClick={() => setComposerOpen(false)}>{t('common.cancel', { defaultValue: 'Cancel' })}</button>
              <button className="sanctuary-button-gold" type="submit" disabled={posting || !body.trim()}>
                {posting ? t('communityHub.posting') : t('communityHub.post')}
              </button>
            </div>
          </form>
          </div>,
          document.body,
        ) : null}

        {!user?.id ? <p className="sanctuary-community-note">{t('communityHub.signIn')}</p> : null}
        {error ? <p className="sanctuary-community-status" data-kind="error" role="alert">{error}</p> : null}
        {notice ? <p className="sanctuary-community-status" role="status">{notice}</p> : null}
        {loading ? <CardSkeleton label={t('communityHub.loading')} /> : null}

        {section === 'groups' ? (
          <div className="sanctuary-community-panel">
            <p className="sanctuary-community-kicker">{t('communityHub.sections.groups')}</p>
            {fellowships.length === 0 ? <p>{t('communityHub.empty')}</p> : fellowships.map((group) => (
              <button key={group.id} className="sanctuary-community-row" type="button" onClick={() => selectFellowship(group.id).then(() => navigate('/fellowship'))}>
                <span>
                  <strong>{group.name}</strong>
                  <span>{t(`communityHub.groupKind.${group.kind || 'fellowship'}`)}{group.description ? ` · ${group.description}` : ''}</span>
                </span>
              </button>
            ))}
            <div className="sanctuary-community-links">
              <Link to="/fellowship">{t('communityHub.openGroups')}</Link>
            </div>
          </div>
        ) : null}

        {section === 'people' ? (
          <div className="sanctuary-community-panel">
            <p>{t('communityHub.privateNote')}</p>
            <div className="sanctuary-community-links">
              <Link to="/friends">{t('communityHub.openFriends')}</Link>
            </div>
          </div>
        ) : null}

        {section === 'prayer' ? (
          <div className="sanctuary-community-links">
            <Link to="/prayer">{t('communityHub.openPrayer')}</Link>
          </div>
        ) : null}
        {section === 'testimonies' ? (
          <div className="sanctuary-community-links">
            <Link to="/testimony-wall">{t('communityHub.openTestimonies')}</Link>
          </div>
        ) : null}

        {section === 'reports' && isAdmin ? reports.map((item) => (
          <article key={item.id} className="sanctuary-community-card">
            <p className="sanctuary-community-kicker">{item.content_type} · {t(`communityHub.status.${item.status || 'open'}`)}</p>
            <p>{item.excerpt}</p>
            <small>{item.reason}</small>
            <div className="sanctuary-community-chips">
              {REVIEW_STATUSES.map((status) => (
                <button key={status} type="button" onClick={() => review(item.id, status)}>{t(`communityHub.status.${status}`)}</button>
              ))}
              {item.content_id ? (
                <button type="button" onClick={() => supabase.rpc('moderate_community_content', {
                  p_subject_type: item.content_type === 'prayer_wall_post' ? 'prayer_wall' : item.content_type,
                  p_subject_id: item.content_id,
                  p_hidden: true,
                }).then(() => setNotice(t('communityHub.hidden')))}>
                  {t('communityHub.hide')}
                </button>
              ) : null}
            </div>
          </article>
        )) : null}

        {!loading && section !== 'groups' && section !== 'people' && section !== 'reports' && rows.length === 0 ? (
          <p className="sanctuary-community-note">{section === 'saved' ? t('communityHub.savedEmpty', { defaultValue: 'Bookmarks you save will appear here.' }) : t('communityHub.empty')}</p>
        ) : null}

        {section !== 'reports' && rows.map((row) => (
          <article key={`${row.subject_type}:${row.subject_id}`} className="sanctuary-community-card">
            <p className="sanctuary-community-kicker">{t(`communityHub.category.${row.category}`, { defaultValue: row.category })} · {authorName(row, t)}</p>
            {row.scripture_ref ? <cite>{row.scripture_ref}</cite> : null}
            {row.scripture_text ? <p>{row.scripture_text}</p> : null}
            <p>{row.excerpt}</p>
            <div className="sanctuary-community-chips">
              {row.subject_type === 'community_post' ? ENCOURAGEMENTS.map((kind) => (
                <button
                  key={kind}
                  type="button"
                  aria-pressed={encouragements[row.subject_id]?.mine === kind}
                  onClick={() => encourage(row.subject_id, kind)}
                >
                  {t(`communityHub.encourage.${kind}`)} {encouragements[row.subject_id]?.[kind] || 0}
                </button>
              )) : null}
              <button type="button" aria-pressed={savedKeys.has(`${row.subject_type}:${row.subject_id}`)} onClick={() => toggleSave(row)}>
                {savedKeys.has(`${row.subject_type}:${row.subject_id}`) ? t('communityHub.saved') : t('communityHub.save')}
              </button>
              {row.subject_type !== 'fellowship_post' ? (
                <button type="button" onClick={() => openReplies(row)}>{t('communityHub.reply')}</button>
              ) : null}
              <button type="button" onClick={() => setReportTarget(row)}>{t('communityHub.report')}</button>
            </div>
            {reportTarget?.subject_id === row.subject_id ? (
              <div className="sanctuary-community-chips">
                {REPORT_REASONS.map((reason) => (
                  <button key={reason} type="button" onClick={() => report(row, t(`communityHub.reportReason.${reason}`))}>
                    {t(`communityHub.reportReason.${reason}`)}
                  </button>
                ))}
              </div>
            ) : null}
            {openId === row.subject_id ? (
              <div className="sanctuary-community-reply">
                {replies.map((reply) => (
                  <p key={reply.id}><strong>{reply.author_label || t('communityHub.anonymousMember')}</strong> {reply.body}</p>
                ))}
                <input
                  value={replyBody}
                  onChange={(event) => setReplyBody(event.target.value.slice(0, 800))}
                  placeholder={t('communityHub.replyPlaceholder')}
                  aria-label={t('communityHub.replyPlaceholder')}
                />
                <button type="button" onClick={() => sendReply(row)}>{t('communityHub.reply')}</button>
              </div>
            ) : null}
          </article>
        ))}
      </div>
    </div>
  )
}
