import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import '../styles/sanctuary-tools.css'

const memoryVerses = [
  { reference: 'John 3:16', text: 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.' },
  { reference: 'Philippians 4:13', text: 'I can do all things through Christ which strengtheneth me.' },
  { reference: 'Proverbs 3:5', text: 'Trust in the LORD with all thine heart; and lean not unto thine own understanding.' },
  { reference: 'Psalm 23:1', text: 'The LORD is my shepherd; I shall not want.' },
  { reference: 'Romans 8:28', text: 'And we know that all things work together for good to them that love God, to them who are the called according to his purpose.' },
  { reference: 'Joshua 1:9', text: 'Have not I commanded thee? Be strong and of a good courage; be not afraid, neither be thou dismayed: for the LORD thy God is with thee whithersoever thou goest.' },
  { reference: '2 Timothy 1:7', text: 'For God hath not given us the spirit of fear; but of power, and of love, and of a sound mind.' },
  { reference: 'Isaiah 41:10', text: 'Fear thou not; for I am with thee: be not dismayed; for I am thy God: I will strengthen thee; yea, I will help thee; yea, I will uphold thee with the right hand of my righteousness.' },
  { reference: 'Matthew 11:28', text: 'Come unto me, all ye that labour and are heavy laden, and I will give you rest.' },
  { reference: '1 Peter 5:7', text: 'Casting all your care upon him; for he careth for you.' },
]

function hideWords(text, ratio) {
  const words = text.split(' ')
  const hideCount = Math.floor(words.length * ratio)
  const hidden = new Set()
  while (hidden.size < hideCount) hidden.add(Math.floor(Math.random() * words.length))
  return words.map((w, i) => (hidden.has(i) ? '___' : w))
}

export default function Memorize() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const [selected, setSelected] = useState(memoryVerses[0])
  const [customText, setCustomText] = useState('')
  const [customRef, setCustomRef] = useState('')
  const [round, setRound] = useState(0)
  const [revealed, setRevealed] = useState({})
  const [completed, setCompleted] = useState(false)

  const sourceText = customText.trim() ? customText.trim() : selected.text
  const sourceRef = customText.trim() ? customRef || 'Custom Verse' : selected.reference
  const ratios = [0, 0.25, 0.5, 0.75, 1]
  const tokens = useMemo(() => hideWords(sourceText, ratios[round]), [sourceText, round])

  const saveMemorized = () => {
    const mk = userStorageKey(user?.id, 'memorized-verses')
    const existing = JSON.parse(localStorage.getItem(mk) || '[]')
    localStorage.setItem(mk, JSON.stringify([{ reference: sourceRef, text: sourceText }, ...existing]))
  }

  const nextRound = () => {
    if (round >= 4) {
      setCompleted(true)
      return
    }
    setRound((r) => r + 1)
    setRevealed({})
  }

  return (
    <div className="content-scroll sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/reading-plans.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">{t('refresh.memorizeKicker')}</p>
          <h1>{t('refresh.memorizeTitle')}</h1>
          <p className="sanctuary-tool-lede">{t('refresh.memorizeLede')}</p>
        </div>
      </header>
      <section className="sanctuary-tool-stack">
        <article className="sanctuary-tool-card">
          <div className="sanctuary-tool-chips">
            {memoryVerses.map((verse) => (
              <button key={verse.reference} type="button" aria-pressed={selected.reference === verse.reference && !customText.trim()} onClick={() => { setSelected(verse); setCustomText(''); setRound(0); setCompleted(false) }}>
                {verse.reference}
              </button>
            ))}
          </div>
          <input className="sanctuary-tool-input" value={customRef} onChange={(event) => setCustomRef(event.target.value)} placeholder={t('refresh.customReference')} aria-label={t('refresh.customReference')} />
          <textarea className="sanctuary-tool-input" value={customText} onChange={(event) => setCustomText(event.target.value)} rows={3} placeholder={t('refresh.pasteVerse')} aria-label={t('refresh.pasteVerse')} />
        </article>
        <article className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">{sourceRef}</p>
          <div className="sanctuary-tool-actions" style={{ marginTop: 12, lineHeight: 2 }}>
            {tokens.map((token, index) => (
              <button key={`${token}-${index}`} type="button" onClick={() => setRevealed((current) => ({ ...current, [index]: true }))}>
                {token === '___' && !revealed[index] ? '___' : sourceText.split(' ')[index]}
              </button>
            ))}
          </div>
          <div className="sanctuary-tool-actions" style={{ marginTop: 16 }}>
            <button type="button" data-primary="true" onClick={nextRound}>{t('refresh.gotIt')}</button>
            <button type="button" onClick={() => { setRound(0); setRevealed({}) }}>{t('refresh.showVerse')}</button>
          </div>
        </article>
        {completed ? (
          <article className="sanctuary-tool-card">
            <p>{t('refresh.memorized')}</p>
            <button type="button" onClick={saveMemorized}>{t('refresh.addMemorized')}</button>
          </article>
        ) : null}
      </section>
    </div>
  )
}
