import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import '../styles/sanctuary-tools.css'
import { userStorageKey } from '../utils/userStorage'

const fastTypes = [
  { id: 'sunrise-sunset', label: 'Sunrise to sunset', hours: 12 },
  { id: 'intermittent', label: 'A 16-hour pause', hours: 16 },
  { id: '24-hours', label: 'One day', hours: 24 },
  { id: 'daniel-3-days', label: 'Three days, Daniel’s pattern', hours: 72 },
  { id: 'custom', label: 'A time you choose', hours: 8 },
]

const encouragements = [
  { ref: 'Isaiah 58:6', text: 'Is not this the kind of fasting I have chosen...', note: 'God uses fasting to free and restore.' },
  { ref: 'Matthew 6:16-18', text: 'When you fast, do not look somber...', note: 'Fast quietly before your Father.' },
  { ref: 'Daniel 10:3', text: 'I ate no choice food... until the three weeks were over.', note: 'Consistency in fasting deepens focus.' },
  { ref: 'Joel 2:12', text: 'Return to me with all your heart, with fasting and weeping.', note: 'Fasting is a return to God’s heart.' },
  { ref: 'Acts 13:2-3', text: 'While they were worshiping the Lord and fasting...', note: 'Fasting can sharpen spiritual direction.' },
]

function readStore(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '{"history":[],"active":null,"notes":[]}')
  } catch {
    return { history: [], active: null, notes: [] }
  }
}

function saveStore(storageKey, v) {
  localStorage.setItem(storageKey, JSON.stringify(v))
}

function formatDuration(ms) {
  const total = Math.floor(ms / 1000)
  const h = String(Math.floor(total / 3600)).padStart(2, '0')
  const m = String(Math.floor((total % 3600) / 60)).padStart(2, '0')
  const s = String(total % 60).padStart(2, '0')
  return `${h}:${m}:${s}`
}

export default function FastingTracker() {
  const { user } = useAuth()
  const storageKey = useMemo(() => userStorageKey(user?.id, 'fasting'), [user?.id])
  const [store, setStore] = useState({ history: [], active: null, notes: [] })
  const [now, setNow] = useState(Date.now())
  const [type, setType] = useState('sunrise-sunset')
  const [customHours, setCustomHours] = useState(8)
  const [intention, setIntention] = useState('')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 220)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    setStore(readStore(storageKey))
  }, [storageKey])

  const active = store.active
  const elapsedMs = active ? now - new Date(active.startedAt).getTime() : 0
  const versePick = encouragements[Math.floor(now / 3600000) % encouragements.length]

  const totalHours = useMemo(
    () => (store.history || []).reduce((sum, h) => sum + (h.durationMs || 0), 0) / 3600000,
    [store.history],
  )
  const personalRecord = useMemo(
    () => Math.max(0, ...(store.history || []).map((h) => (h.durationMs || 0) / 3600000)),
    [store.history],
  )

  const startFast = () => {
    const selected = fastTypes.find((f) => f.id === type)
    const targetHours = type === 'custom' ? Number(customHours || 1) : selected.hours
    const next = {
      ...store,
      active: {
        id: Date.now(),
        type,
        typeLabel: selected.label,
        intention: intention.trim(),
        startedAt: new Date().toISOString(),
        targetHours,
      },
    }
    setStore(next)
    saveStore(storageKey, next)
    setIntention('')
  }

  const breakFast = () => {
    if (!active) return
    if (!window.confirm('End this time of prayer? You can eat whenever you need to.')) return
    const endedAt = new Date().toISOString()
    const durationMs = Date.now() - new Date(active.startedAt).getTime()
    const entry = { ...active, endedAt, durationMs, date: new Date().toLocaleDateString() }
    const next = { ...store, active: null, history: [entry, ...(store.history || [])].slice(0, 100) }
    setStore(next)
    saveStore(storageKey, next)
  }

  const addNote = () => {
    if (!note.trim() || !active) return
    const next = {
      ...store,
      notes: [{ id: Date.now(), text: note.trim(), at: new Date().toISOString() }, ...(store.notes || [])].slice(0, 80),
    }
    setStore(next)
    saveStore(storageKey, next)
    setNote('')
  }

  return (
    <div className="content-scroll sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/fasting.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">Reflection</p>
          <h1>Fasting</h1>
          <p className="sanctuary-tool-caution">A voluntary time for prayer and attention. It is not a measure of faith, and it is not medical advice. Eat whenever your health requires it.</p>
        </div>
      </header>
      {active ? (
        <section className="sanctuary-tool-card">
          <div className="sanctuary-fast-ring">{formatDuration(elapsedMs)}</div>
          <button type="button" onClick={breakFast}>End this time</button>
          <p>Set aside since {new Date(active.startedAt).toLocaleTimeString()}</p>
          <p className="sanctuary-tool-kicker">{active.typeLabel}</p>
          <div className="sanctuary-tool-card">
            <p className="sanctuary-tool-lede">{versePick.text}</p>
            <p className="sanctuary-tool-kicker">{versePick.ref}</p>
            <p>{versePick.note}</p>
          </div>
          <div className="sanctuary-tool-actions">
            <input value={note} onChange={(e) => setNote(e.target.value)} className="sanctuary-tool-input" placeholder="A prayer from this time" />
            <button type="button" data-primary="true" onClick={addNote}>Save</button>
          </div>
        </section>
      ) : (
        <section className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">Set aside a time</p>
          <div className="sanctuary-tool-stack">
            {fastTypes.map((f) => (
              <label key={f.id}>
                <input type="radio" checked={type === f.id} onChange={() => setType(f.id)} /> {f.label}
              </label>
            ))}
            {type === 'custom' ? (
              <input type="number" min={1} max={168} value={customHours} onChange={(e) => setCustomHours(e.target.value)} className="sanctuary-tool-input" aria-label="Hours you choose" placeholder="Hours" />
            ) : null}
            <input value={intention} onChange={(e) => setIntention(e.target.value)} className="sanctuary-tool-input" placeholder="What are you seeking God for? (optional)" />
            <button type="button" data-primary="true" onClick={startFast}>Begin in prayer</button>
          </div>
        </section>
      )}
      <section className="sanctuary-tool-card">
        <div className="sanctuary-tool-actions">
          <p className="sanctuary-tool-kicker">Remembered times</p>
          <button type="button" onClick={() => { if (window.confirm('Clear this history?')) { const next = { ...store, history: [] }; setStore(next); saveStore(storageKey, next) } }}>Clear</button>
        </div>
        <p className="sanctuary-tool-note">Time set aside: {totalHours.toFixed(1)} hours. Longest time: {personalRecord.toFixed(1)} hours.</p>
        <div className="sanctuary-tool-stack">
          {loading ? (
            <p className="sanctuary-tool-status" role="status">Loading…</p>
          ) : store.history.length ? store.history.map((h) => (
            <article key={h.id}>
              <p>{h.typeLabel}</p>
              <p className="sanctuary-tool-note">{h.date} — {(h.durationMs / 3600000).toFixed(1)} hours</p>
              <button type="button" onClick={() => { const next = { ...store, history: store.history.filter((e) => e.id !== h.id) }; setStore(next); saveStore(storageKey, next) }}>Remove</button>
            </article>
          )) : <p>When you set time aside, it will be remembered here. Nothing is required.</p>}
        </div>
      </section>
    </div>
  )
}
