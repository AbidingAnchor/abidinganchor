import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Send, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'
import { userStorageKey } from '../utils/userStorage'
import { postCompanion } from '../utils/aiRequest'
import { segmentCompanionText } from '../utils/companionText'
import '../styles/sanctuary-companion.css'
import { InlineStatus } from '../components/SanctuaryPlaceholders'

const PROMPT_KEYS = ['promptContext', 'promptGrace', 'promptPsalm', 'promptParable', 'promptForgiveness']

function welcomeMessage(t) {
  return { id: 'welcome', role: 'assistant', content: t('companion.welcome') }
}

function sessionTitle(session, fallback) {
  const question = (session?.messages || []).find((message) => message.role === 'user' && message.id !== 'welcome')
  const text = String(question?.content || '').replace(/\s+/g, ' ').trim()
  return text ? text.slice(0, 72) : fallback
}

function CompanionBody({ content, citations = [] }) {
  const { t } = useTranslation()
  const verified = new Set(citations.map((citation) => String(citation.reference || '').toLowerCase()))
  const segments = segmentCompanionText(content)
  return segments.map((segment, index) => {
    if (segment.type === 'reference') {
      const linked = verified.has(segment.text.toLowerCase())
      return linked
        ? <Link key={index} className="sanctuary-companion-reference" to={`/search?q=${encodeURIComponent(segment.text)}`}>{segment.text}</Link>
        : <cite key={index} className="sanctuary-companion-reference" aria-label={t('companion.referenceLabel')}>{segment.text}</cite>
    }
    if (segment.type === 'quotation') {
      return <q key={index} className="sanctuary-companion-quotation" aria-label={t('companion.scriptureLabel')}>{segment.text}</q>
    }
    const note = segment.text.trimStart().startsWith('Study note:')
    return <span key={index} className={note ? 'sanctuary-companion-note' : undefined}>{segment.text}</span>
  })
}

export default function AICompanion() {
  const { t } = useTranslation()
  const { user, profile } = useAuth()
  const historyKey = useMemo(() => userStorageKey(user?.id, 'ai-chats'), [user?.id])
  const location = useLocation()
  const navigate = useNavigate()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState(null)
  const [limit, setLimit] = useState(5)
  const [messages, setMessages] = useState(() => [welcomeMessage(t)])
  const [sessionId, setSessionId] = useState(() => `${Date.now()}`)
  const [sessions, setSessions] = useState([])
  const [historyOpen, setHistoryOpen] = useState(false)
  const [limitOpen, setLimitOpen] = useState(false)
  const [offline, setOffline] = useState(() => typeof navigator !== 'undefined' && navigator.onLine === false)
  const containerRef = useRef(null)
  const closeHistoryRef = useRef(null)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(historyKey) || '[]')
      setSessions(Array.isArray(saved) ? saved.slice(0, 5) : [])
    } catch {
      setSessions([])
    }
  }, [historyKey])

  useEffect(() => {
    const onOffline = () => setOffline(true)
    const onOnline = () => setOffline(false)
    window.addEventListener('offline', onOffline)
    window.addEventListener('online', onOnline)
    return () => {
      window.removeEventListener('offline', onOffline)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  useEffect(() => {
    containerRef.current?.scrollTo({ top: containerRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages, loading, notice])

  useEffect(() => {
    const followUp = location.state?.heartFollowUp
    if (typeof followUp === 'string' && followUp.trim()) setInput(followUp.trim())
    if (!followUp && !location.state?.aiCompanionContext?.verse) return
    navigate(location.pathname, { replace: true, state: {} })
  }, [location.state, location.pathname, navigate])

  useEffect(() => {
    const stored = (messages || []).filter((message) => message.id !== 'welcome')
    if (stored.length === 0) return
    let existing = []
    try {
      const parsed = JSON.parse(localStorage.getItem(historyKey) || '[]')
      existing = Array.isArray(parsed) ? parsed : []
    } catch {
      existing = []
    }
    const session = { id: sessionId, updatedAt: new Date().toISOString(), messages }
    const next = [session, ...existing.filter((item) => item.id !== sessionId)].slice(0, 5)
    localStorage.setItem(historyKey, JSON.stringify(next))
    setSessions(next)
  }, [messages, sessionId, historyKey])

  useEffect(() => {
    if (historyOpen) closeHistoryRef.current?.focus()
  }, [historyOpen])

  const resetConversation = () => {
    setMessages([welcomeMessage(t)])
    setInput('')
    setNotice(null)
    setSessionId(`${Date.now()}`)
  }

  const openSession = (session) => {
    if (!session?.messages) return
    setSessionId(session.id)
    setMessages(session.messages)
    setNotice(null)
    setHistoryOpen(false)
  }

  const deleteSession = async (id) => {
    const next = sessions.filter((session) => session.id !== id)
    setSessions(next)
    localStorage.setItem(historyKey, JSON.stringify(next))
    if (id === sessionId) resetConversation()
    if (user?.id) {
      await supabase.from('ai_conversations').delete().eq('user_id', user.id).eq('session_id', id)
    }
  }

  const sendMessage = async (promptText) => {
    const text = String(promptText || '').trim()
    if (!text || loading) return
    if (offline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
      setOffline(true)
      setNotice({ kind: 'offline' })
      setInput(text)
      return
    }

    const prior = messages.filter((message) => message.id !== 'welcome')
    const userMessage = { id: `${Date.now()}-user`, role: 'user', content: text }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    setNotice(null)
    setLoading(true)

    try {
      const data = await postCompanion({
        messages: [...prior, userMessage].map((message) => ({ role: message.role, content: message.content })),
        displayName: profile?.display_name || profile?.username || 'friend',
      })
      const aiText = typeof data?.reply === 'string' ? data.reply.trim() : ''
      if (!aiText) throw Object.assign(new Error('empty'), { status: 502 })
      if (data?.limit) setLimit(data.limit)
      setMessages((prev) => [...prev, {
        id: `${Date.now()}-assistant`,
        role: 'assistant',
        content: aiText,
        citations: Array.isArray(data?.knowledge?.citations) ? data.knowledge.citations : [],
      }])
      if (user?.id && data?.conversationSummary) {
        const payload = {
          user_id: user.id,
          session_id: sessionId,
          summary: data.conversationSummary.summary,
          last_topic: data.conversationSummary.last_topic,
          emotional_tone: data.conversationSummary.emotional_tone,
          follow_up_sent: false,
          follow_up_scheduled_at: new Date(Date.now() + 20 * 60 * 60 * 1000).toISOString(),
          updated_at: new Date().toISOString(),
        }
        const saved = await supabase.from('ai_conversations').upsert(payload, { onConflict: 'user_id,session_id' })
        if (saved.error) {
          await supabase.from('ai_conversations').insert({
            user_id: payload.user_id,
            summary: payload.summary,
            last_topic: payload.last_topic,
            emotional_tone: payload.emotional_tone,
            follow_up_sent: payload.follow_up_sent,
            follow_up_scheduled_at: payload.follow_up_scheduled_at,
            updated_at: payload.updated_at,
          })
        }
      }
      if (user?.id) void supabase.from('ai_logs').insert({ user_id: user.id })
    } catch (error) {
      if (error?.status === 429) {
        setLimit(error.limit || limit)
        setLimitOpen(true)
        setMessages((prev) => prev.filter((message) => message.id !== userMessage.id))
        setInput(text)
      } else if (error?.status === 0) {
        setNotice({ kind: 'offline' })
        setInput(text)
      } else {
        setNotice({ kind: 'error' })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="content-scroll sanctuary-companion">
      <section className="sanctuary-companion-hero" aria-labelledby="companion-title">
        <img
          src={`${import.meta.env.BASE_URL}images/sanctuary-companion.webp`}
          alt=""
          width="1600"
          height="900"
        />
        <div className="sanctuary-companion-hero-copy">
          <p className="sanctuary-companion-kicker">{t('companion.kicker')}</p>
          <h1 id="companion-title">{t('companion.heading')}</h1>
          <p className="sanctuary-companion-lede">{t('companion.lede')}</p>
          <p className="sanctuary-companion-boundary">{t('companion.boundary')}</p>
        </div>
      </section>

      <div className="sanctuary-companion-body">
        <div className="sanctuary-companion-toolbar">
          <button type="button" aria-expanded={historyOpen} aria-controls="companion-history" onClick={() => setHistoryOpen(true)}>
            {t('companion.history')}
          </button>
          <button type="button" onClick={resetConversation}>{t('companion.newStudy')}</button>
        </div>

        <div ref={containerRef} className="sanctuary-companion-thread" role="log" aria-live="polite" aria-relevant="additions">
          {messages.map((message) => (
            <div key={message.id} className="sanctuary-companion-row" data-role={message.role}>
              <article className="sanctuary-companion-bubble">
                <p className="sanctuary-companion-who">{message.role === 'assistant' ? t('companion.aiLabel') : t('companion.youLabel')}</p>
                <p><CompanionBody content={message.content} citations={message.citations} /></p>
                {message.citations?.length ? (
                  <p className="sanctuary-companion-citations">
                    {message.citations.map((citation) => (
                      <Link key={citation.reference} to={`/search?q=${encodeURIComponent(citation.reference)}`}>{citation.reference}</Link>
                    ))}
                  </p>
                ) : null}
              </article>
            </div>
          ))}
          {loading ? <InlineStatus label={t('companion.loading')} /> : null}
          {notice ? (
            <p className="sanctuary-companion-status" data-kind={notice.kind === 'error' ? 'error' : 'offline'} role="status">
              <strong>{t(notice.kind === 'error' ? 'companion.errorBody' : 'companion.offlineTitle')}</strong>
              {' '}
              {notice.kind === 'error' ? null : t('companion.offlineBody')}
            </p>
          ) : null}
        </div>
      </div>

      <form
        className="sanctuary-companion-composer"
        onSubmit={(event) => {
          event.preventDefault()
          sendMessage(input)
        }}
      >
        <div className="sanctuary-companion-suggestions" role="group" aria-label={t('companion.suggestionsLabel')}>
          {PROMPT_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              className="sanctuary-companion-suggestion"
              disabled={loading || offline}
              onClick={() => sendMessage(t(`companion.${key}`))}
            >
              {t(`companion.${key}`)}
            </button>
          ))}
        </div>
        <div className="sanctuary-companion-composer-inner">
          <label htmlFor="companion-question">{t('companion.composerLabel')}</label>
          <textarea
            id="companion-question"
            rows={2}
            maxLength={2000}
            value={input}
            placeholder={t('companion.placeholder')}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault()
                sendMessage(input)
              }
            }}
          />
          <button type="submit" className="sanctuary-companion-send" disabled={loading || offline || !input.trim()} aria-busy={loading} aria-label={t('companion.send')}>
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
      </form>

      {historyOpen ? (
        <div className="sanctuary-companion-scrim" onClick={() => setHistoryOpen(false)}>
          <div
            id="companion-history"
            className="sanctuary-companion-history"
            role="dialog"
            aria-modal="true"
            aria-labelledby="companion-history-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="companion-history-title">{t('companion.historyTitle')}</h2>
            <p>{t('companion.historyPrivacy')}</p>
            {sessions.length === 0 ? <p>{t('companion.historyEmpty')}</p> : (
              <ul>
                {sessions.map((session) => (
                  <li key={session.id}>
                    <button type="button" onClick={() => openSession(session)}>{sessionTitle(session, t('companion.history'))}</button>
                    <button type="button" data-danger="true" aria-label={t('companion.deleteStudy')} onClick={() => deleteSession(session.id)}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <div className="sanctuary-companion-history-close">
              <button type="button" ref={closeHistoryRef} onClick={() => setHistoryOpen(false)}>{t('companion.close')}</button>
            </div>
          </div>
        </div>
      ) : null}

      {limitOpen ? (
        <div className="sanctuary-companion-scrim" onClick={() => setLimitOpen(false)}>
          <div className="sanctuary-companion-limit" role="dialog" aria-modal="true" aria-labelledby="companion-limit-title" onClick={(event) => event.stopPropagation()}>
            <h2 id="companion-limit-title">{t('companion.limitTitle')}</h2>
            <p>{t('companion.limitBody', { limit })}</p>
            <div className="sanctuary-companion-limit-actions">
              <button type="button" onClick={() => setLimitOpen(false)}>{t('companion.close')}</button>
              <button type="button" data-primary="true" onClick={() => { setLimitOpen(false); navigate('/settings/membership') }}>{t('companion.seePlans')}</button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  )
}
