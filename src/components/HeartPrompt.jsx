import { useId, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { useGuestSignupModal } from '../context/GuestSignupModalContext'
import { useIsGuestSession } from '../hooks/useIsGuestSession'
import { saveToJournal } from '../utils/journal'
import { fetchVerse, isScriptureText } from '../utils/bibleTranslation'
import { apiFetch } from '../utils/apiFetch'
import { readApiJson } from '../utils/apiJson'
import '../styles/sanctuary-heart.css'

const BOOK_NUMBERS = {
  Genesis: 1, Exodus: 2, Leviticus: 3, Numbers: 4, Deuteronomy: 5, Joshua: 6, Judges: 7, Ruth: 8,
  '1 Samuel': 9, '2 Samuel': 10, '1 Kings': 11, '2 Kings': 12, '1 Chronicles': 13, '2 Chronicles': 14,
  Ezra: 15, Nehemiah: 16, Esther: 17, Job: 18, Psalm: 19, Psalms: 19, Proverbs: 20, Ecclesiastes: 21,
  'Song of Solomon': 22, Isaiah: 23, Jeremiah: 24, Lamentations: 25, Ezekiel: 26, Daniel: 27, Hosea: 28,
  Joel: 29, Amos: 30, Obadiah: 31, Jonah: 32, Micah: 33, Nahum: 34, Habakkuk: 35, Zephaniah: 36,
  Haggai: 37, Zechariah: 38, Malachi: 39, Matthew: 40, Mark: 41, Luke: 42, John: 43, Acts: 44,
  Romans: 45, '1 Corinthians': 46, '2 Corinthians': 47, Galatians: 48, Ephesians: 49, Philippians: 50,
  Colossians: 51, '1 Thessalonians': 52, '2 Thessalonians': 53, '1 Timothy': 54, '2 Timothy': 55,
  Titus: 56, Philemon: 57, Hebrews: 58, James: 59, '1 Peter': 60, '2 Peter': 61, '1 John': 62,
  '2 John': 63, '3 John': 64, Jude: 65, Revelation: 66,
}

async function localizeHeartScripture(verses, lang) {
  const localized = []
  for (const verse of verses || []) {
    const match = String(verse.reference || '').match(/^(.+?)\s+(\d+):(\d+)/)
    const book = match ? BOOK_NUMBERS[match[1]] : null
    if (!book) {
      localized.push(verse)
      continue
    }
    const text = await fetchVerse(book, Number(match[2]), Number(match[3]), lang)
    localized.push(text && isScriptureText(text) ? { ...verse, text } : verse)
  }
  return localized
}

function localizeReference(reference, t) {
  const match = String(reference || '').match(/^(.+?)\s+(\d+:\d+(?:[-–]\d+)?)$/)
  if (!match) return reference
  const bookKey = match[1].toLowerCase().replace(/\s+/g, '')
  const book = t(`bible.books.${bookKey}`, { defaultValue: match[1] })
  return `${book} ${match[2]}`
}

function localizeHeartResult(payload, lang, t) {
  if (!payload || lang === 'en') return payload
  const topic = payload.topic || ''
  const noteKey = topic ? `heart.notes.${topic}` : ''
  const localizedNotice = payload.crisis
    ? t('heart.crisisNotice')
    : payload.matched
      ? t('heart.notice')
      : t('heart.unmatchedNotice')
  const context = noteKey && t(`${noteKey}.context`, { defaultValue: '' })
  const reflection = noteKey && t(`${noteKey}.reflection`, { defaultValue: '' })
  const prayer = noteKey && t(`${noteKey}.prayer`, { defaultValue: '' })
  const scripture = (payload.scripture || []).map((verse) => ({
    ...verse,
    displayReference: localizeReference(verse.reference, t),
  }))
  const reference = scripture[0]?.displayReference || payload.scripture?.[0]?.reference || ''
  return {
    ...payload,
    scripture,
    label: topic ? t(`heart.topics.${topic}`, { defaultValue: payload.label }) : payload.label,
    notice: localizedNotice || payload.notice,
    context: context || payload.context,
    reflection: reflection || payload.reflection,
    prayer: prayer || payload.prayer,
    followUp: payload.followUp
      ? t('heart.followUpPrompt', { reference: reference || t('heart.passageFallback') })
      : payload.followUp,
  }
}

const TOPIC_IDS = [
  'anxiety',
  'grief',
  'anger',
  'temptation',
  'doubt',
  'forgiveness',
  'purpose',
  'relationships',
  'finances',
  'loneliness',
]

export default function HeartPrompt() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { user } = useAuth()
  const isGuest = useIsGuestSession()
  const { openGuestSignupModal } = useGuestSignupModal()
  const promptId = useId()
  const resultRef = useRef(null)
  const [text, setText] = useState('')
  const [topic, setTopic] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [saveState, setSaveState] = useState('')

  const ask = async (nextTopic = topic, nextText = text) => {
    const trimmed = nextText.trim()
    if (!trimmed && !nextTopic) {
      setError(t('heart.needInput'))
      return
    }
    setLoading(true)
    setError('')
    setSaveState('')
    setResult(null)
    try {
      const response = await apiFetch('/api/heart', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: nextTopic, text: trimmed }),
      })
      const payload = await readApiJson(response).catch(() => null)
      if (!response.ok || !payload) throw new Error(payload?.error || 'unavailable')
      const lang = String(i18n.language || 'en').slice(0, 2)
      const scripture = lang === 'en'
        ? (payload.scripture || []).filter((verse) => isScriptureText(verse.text))
        : await localizeHeartScripture(payload.scripture, lang)
      setResult(localizeHeartResult({ ...payload, scripture }, lang, t))
      requestAnimationFrame(() => resultRef.current?.focus())
    } catch {
      setError(t('heart.unavailable'))
    } finally {
      setLoading(false)
    }
  }

  const chooseTopic = (id) => {
    setTopic(id)
    void ask(id, text)
  }

  const save = async () => {
    if (!result?.scripture?.length) return
    if (isGuest || !user?.id) {
      openGuestSignupModal()
      return
    }
    setSaveState('saving')
    const saved = await saveToJournal({
      userId: user.id,
      verse: result.scripture.map((verse) => verse.text).join('\n\n'),
      reference: result.scripture.map((verse) => verse.reference).join('; '),
      note: [text.trim() ? `On my heart: ${text.trim()}` : '', result.context, result.reflection, result.prayer].filter(Boolean).join('\n\n'),
      tags: ['reflection'],
    })
    setSaveState(saved ? 'saved' : 'error')
  }

  const followUp = () => {
    if (!result?.followUp) return
    if (isGuest || !user?.id) {
      openGuestSignupModal()
      return
    }
    navigate('/ai-companion', { state: { heartFollowUp: result.followUp } })
  }

  const firstReference = result?.scripture?.[0]?.reference || ''

  return (
    <details className="sanctuary-heart">
      <summary>
        <span className="sanctuary-heart-kicker">{t('heart.kicker')}</span>
        <span id={promptId}>{t('heart.prompt')}</span>
      </summary>
      <p className="sanctuary-heart-lede">
        {t('heart.lede')}
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault()
          void ask()
        }}
      >
        <label htmlFor="heart-text">{t('heart.carrying')}</label>
        <textarea
          id="heart-text"
          rows={3}
          maxLength={600}
          value={text}
          placeholder={t('heart.placeholder')}
          onChange={(event) => setText(event.target.value)}
        />
        <div className="sanctuary-heart-topics" role="group" aria-label={t('heart.topicsLabel')}>
          {TOPIC_IDS.map((id) => (
            <button
              key={id}
              type="button"
              aria-pressed={topic === id}
              onClick={() => chooseTopic(id)}
              disabled={loading}
            >
              {t(`heart.topics.${id}`)}
            </button>
          ))}
        </div>
        <button type="submit" className="sanctuary-heart-submit" disabled={loading} aria-busy={loading}>
          {loading ? t('heart.lookingUp') : t('heart.showScripture')}
        </button>
      </form>
      {error ? <p className="sanctuary-heart-error" role="alert">{error}</p> : null}
      <div className="sanctuary-heart-result" aria-live="polite">
        {result ? (
          <article>
            <h3 ref={resultRef} tabIndex={-1}>{topic ? t(`heart.topics.${topic}`) : (result.label || t('heart.passageFallback'))}</h3>
            <p className="sanctuary-heart-notice">{result.notice}</p>
            {result.scripture?.map((verse) => (
              <blockquote key={verse.osis}>
                <p>{verse.text}</p>
                <Link to={`/search?q=${encodeURIComponent(verse.reference)}`}>{verse.displayReference || verse.reference}</Link>
              </blockquote>
            ))}
            {result.context ? <p>{result.context}</p> : null}
            {result.reflection ? (
              <p className="sanctuary-heart-reflection"><strong>{t('heart.sitWith')}</strong>{result.reflection}</p>
            ) : null}
            {result.prayer ? (
              <details>
                <summary>{t('heart.prayerSummary')}</summary>
                <p>{result.prayer}</p>
              </details>
            ) : null}
            <div className="sanctuary-heart-actions">
              {firstReference ? <Link to={`/search?q=${encodeURIComponent(firstReference)}`}>{t('heart.openBible')}</Link> : null}
              {result.scripture?.length ? (
                <button type="button" onClick={save} disabled={saveState === 'saving'}>
                  {saveState === 'saved' ? t('heart.saved') : t('heart.save')}
                </button>
              ) : null}
              {result.followUp ? <button type="button" onClick={followUp}>{t('heart.followUp')}</button> : null}
            </div>
            {saveState === 'error' ? <p className="sanctuary-heart-error" role="alert">{t('heart.saveError')}</p> : null}
          </article>
        ) : null}
      </div>
    </details>
  )
}
