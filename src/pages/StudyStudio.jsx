import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { postStudy, postStudySync } from '../utils/aiRequest'
import { mergeDocuments, openDay, readStudio, rememberStudy, saveBookmark, savePlan, writeStudio } from '../utils/studyNotebook'
import '../styles/sanctuary-study.css'

const TABS = [
  ['study', 'Scripture'],
  ['plans', 'Plans'],
  ['notebook', 'Notebook'],
  ['workbook', 'Workbook'],
]

const BOOKS = ['John', 'Genesis', 'Psalms', 'Isaiah', 'Romans', 'Matthew']

export default function StudyStudio() {
  const { user } = useAuth()
  const [section, setSection] = useState('study')
  const [access, setAccess] = useState(null)
  const [passage, setPassage] = useState('John 3:16')
  const [focus, setFocus] = useState('')
  const [book, setBook] = useState('')
  const [days, setDays] = useState(7)
  const [study, setStudy] = useState(null)
  const [assist, setAssist] = useState('')
  const [plan, setPlan] = useState(null)
  const [studio, setStudio] = useState({ notebooks: [], plans: [], opened: {}, history: [] })
  const [syncNote, setSyncNote] = useState('')
  const [topic, setTopic] = useState('General')
  const [note, setNote] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!user?.id) return
    const local = readStudio(window.localStorage, user.id)
    setStudio(local)
    let active = true
    postStudy({ action: 'access' })
      .then((payload) => { if (active) setAccess(payload.access) })
      .catch(() => { if (active) setError('Study Studio did not open. Please try again.') })
    postStudySync({ action: 'pull' })
      .then(async (payload) => {
        if (!active) return
        const merged = mergeDocuments(local, payload.document)
        writeStudio(window.localStorage, user.id, merged)
        setStudio(merged)
        await postStudySync({ action: 'push', document: merged })
        if (active) setSyncNote('Notebooks are saved with your account.')
      })
      .catch(() => { if (active) setSyncNote('Saved on this device. The account copy will be tried again when Study Studio opens.') })
    return () => { active = false }
  }, [user?.id])

  const persist = (next) => {
    setStudio(next)
    if (!user?.id) return
    writeStudio(window.localStorage, user.id, next)
    postStudySync({ action: 'push', document: next })
      .then(() => setSyncNote('Notebooks are saved with your account.'))
      .catch(() => setSyncNote('Saved on this device. The account copy will be tried again when Study Studio opens.'))
  }

  const run = async (body, apply) => {
    setLoading(true)
    setError('')
    try {
      const payload = await postStudy(body)
      apply(payload)
    } catch (caught) {
      setError(caught?.code === 'member-study'
        ? `${caught.message} ${caught.detail || ''}`.trim()
        : (caught?.message || 'That study did not come back.'))
    } finally {
      setLoading(false)
    }
  }

  const openStudy = (nextPassage) => {
    setPassage(nextPassage)
    setAssist('')
    run({ action: 'study', passage: nextPassage }, (payload) => {
      setStudy(payload.study)
      persist(rememberStudy(readStudio(window.localStorage, user.id), {
        id: payload.study.scripture.osis[0] || payload.study.reference,
        title: payload.study.reference,
        kind: 'study',
        reference: payload.study.reference,
      }))
    })
  }

  const openPlan = (introductory) => {
    run({ action: 'plan', days: introductory ? 7 : days, focus: introductory ? '' : focus, book: introductory ? '' : book, introductory }, (payload) => {
      setPlan(payload.plan)
      persist(rememberStudy(savePlan(readStudio(window.localStorage, user.id), payload.plan), {
        id: payload.plan.id,
        title: payload.plan.title,
        kind: 'plan',
      }))
      setSection('workbook')
    })
  }

  const markOpened = (day) => {
    if (!plan) return
    persist(openDay(studio, plan.id, day))
  }

  const bookmark = () => {
    if (!study) return
    persist(saveBookmark(studio, {
      topic,
      reference: study.reference,
      text: study.scripture.text,
      note,
    }))
    setNote('')
    setSection('notebook')
  }

  const assistNote = () => {
    if (!study) return
    run({ action: 'assist', passage: study.reference }, (payload) => setAssist(payload.assist || ''))
  }

  const openedCount = plan ? (studio.opened?.[plan.id] || []).length : 0
  const member = Boolean(access?.member)
  const savedPlans = studio.plans || []
  const resumeItem = studio.history?.[0]
  const notebookGroups = useMemo(() => {
    const groups = new Map()
    for (const entry of studio.notebooks || []) {
      const key = entry.topic || 'General'
      groups.set(key, [...(groups.get(key) || []), entry])
    }
    return [...groups.entries()]
  }, [studio.notebooks])

  const resume = () => {
    if (!resumeItem) return
    if (resumeItem.kind === 'plan') {
      const saved = savedPlans.find((item) => item.id === resumeItem.id)
      if (saved) {
        setPlan(saved)
        setSection('workbook')
      }
      return
    }
    if (resumeItem.reference) openStudy(resumeItem.reference)
  }
  const heading = useMemo(() => (member ? 'Member study' : 'Introductory study'), [member])

  return (
    <main className="content-scroll sanctuary-study">
      <section className="sanctuary-study-hero">
        <p className="sanctuary-study-kicker">Study Studio</p>
        <h1>Study Scripture with its setting</h1>
        <p className="sanctuary-study-lede">
          {heading}. Scripture and study notes come from passages already in Abiding Anchor. Notebooks stay with your account. An assisted note uses one Bible Companion message.
        </p>
        <div className="sanctuary-study-tabs" role="tablist" aria-label="Study Studio">
          {TABS.map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={section === id} aria-pressed={section === id} onClick={() => setSection(id)}>
              {label}
            </button>
          ))}
        </div>
        {syncNote ? <p role="status">{syncNote}</p> : null}
        {resumeItem ? (
          <div className="sanctuary-study-actions">
            <button type="button" onClick={resume}>Resume {resumeItem.title}</button>
          </div>
        ) : null}
        {error ? (
          <p className="sanctuary-study-error" role="alert">
            {error} {error.includes('membership') ? <Link to="/supporter-upgrade">See membership</Link> : null}
          </p>
        ) : null}
      </section>

      {section === 'study' ? (
        <section className="sanctuary-study-stack" aria-labelledby="study-heading">
          <h2 id="study-heading" className="sanctuary-study-kicker">Deep Scripture study</h2>
          <form onSubmit={(event) => { event.preventDefault(); openStudy(passage) }}>
            <label htmlFor="study-passage">Passage</label>
            <input id="study-passage" value={passage} onChange={(event) => setPassage(event.target.value)} />
            <div className="sanctuary-study-actions">
              <button type="submit" className="sanctuary-study-primary" disabled={loading} aria-busy={loading}>Open this passage</button>
              <button type="button" onClick={() => openStudy('John 3:16')}>Introductory study</button>
            </div>
          </form>
          {study ? <StudyResult study={study} member={member} assist={assist} loading={loading} onAssist={assistNote} topic={topic} setTopic={setTopic} note={note} setNote={setNote} onSave={bookmark} /> : null}
        </section>
      ) : null}

      {section === 'plans' ? (
        <section className="sanctuary-study-stack">
          <h2 className="sanctuary-study-kicker">Study plans</h2>
          <p>The introductory plan is seven days and stays available on a free account. Plans of 14 and 30 days are for monthly and lifetime members, including Founders.</p>
          <form onSubmit={(event) => { event.preventDefault(); openPlan(false) }}>
            <label htmlFor="study-focus">Topic, verse, or spiritual goal</label>
            <input id="study-focus" value={focus} onChange={(event) => setFocus(event.target.value)} placeholder="Forgiveness, John 1:1, or a goal" />
            <label htmlFor="study-book">Biblical book</label>
            <select id="study-book" value={book} onChange={(event) => setBook(event.target.value)}>
              <option value="">Choose a book</option>
              {BOOKS.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <div className="sanctuary-study-days" role="group" aria-label="Plan length">
              {[7, 14, 30].map((count) => (
                <button key={count} type="button" aria-pressed={days === count} onClick={() => setDays(count)}>{count} days</button>
              ))}
            </div>
            <div className="sanctuary-study-actions">
              <button type="submit" className="sanctuary-study-primary" disabled={loading}>Build this plan</button>
              <button type="button" onClick={() => openPlan(true)}>Open the introductory plan</button>
            </div>
          </form>
          {savedPlans.length ? (
            <div className="sanctuary-study-panel">
              <h3>Saved plans</h3>
              <div className="sanctuary-study-actions">
                {savedPlans.map((item) => (
                  <button key={item.id} type="button" onClick={() => { setPlan(item); setSection('workbook') }}>{item.title}</button>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      ) : null}

      {section === 'notebook' ? (
        <section className="sanctuary-study-stack">
          <h2 className="sanctuary-study-kicker">Notebook</h2>
          <p>Bookmarks and notes reopen here without another study request.</p>
          {notebookGroups.length ? notebookGroups.map(([group, entries]) => (
            <div key={group}>
              <h3>{group}</h3>
              {entries.map((entry) => (
                <article key={entry.id} className="sanctuary-study-card">
                  <h3>{entry.reference}</h3>
                  <blockquote><p>{entry.text}</p></blockquote>
                  {entry.note ? <p>{entry.note}</p> : null}
                </article>
              ))}
            </div>
          )) : <p>Save a passage from Scripture study to start a notebook.</p>}
        </section>
      ) : null}

      {section === 'workbook' ? (
        <section className="sanctuary-study-workbook" aria-labelledby="workbook-heading">
          <div className="sanctuary-study-actions no-print">
            <h2 id="workbook-heading" className="sanctuary-study-kicker">Workbook</h2>
            <button type="button" onClick={() => window.print()}>Print this study</button>
          </div>
          {plan ? (
            <>
              <h3>{plan.title}</h3>
              <p className="sanctuary-study-opened">{plan.progressLabel}: {openedCount} of {plan.days}. Opening a day does not rank your faith.</p>
              {plan.items.map((item) => (
                <article key={item.day} className="sanctuary-study-card">
                  <p className="sanctuary-study-label">Day {item.day}</p>
                  <h3>{item.reference}</h3>
                  <blockquote><p>{item.text}</p></blockquote>
                  <p><span className="sanctuary-study-label">{item.contextCertainty}</span> {item.context}</p>
                  <p><strong>Reflection. </strong>{item.reflection}</p>
                  <p><strong>Practice. </strong>{item.application}</p>
                  <button type="button" className="no-print" aria-pressed={(studio.opened?.[plan.id] || []).includes(item.day)} onClick={() => markOpened(item.day)}>
                    I opened this day
                  </button>
                </article>
              ))}
            </>
          ) : <p>Build a plan, or reopen one from Plans.</p>}
        </section>
      ) : null}
    </main>
  )
}

function StudyResult({ study, member, assist, loading, onAssist, topic, setTopic, note, setNote, onSave }) {
  return (
    <div className="sanctuary-study-grid">
      <article className="sanctuary-study-panel">
        <p className="sanctuary-study-label">Scripture · {study.scripture.title}</p>
        <h3>{study.reference}</h3>
        <blockquote><p>{study.scripture.text}</p></blockquote>
        <p><Link to={`/search?q=${encodeURIComponent(study.reference)}`}>Open in Bible</Link></p>
        {study.comparisons.map((row) => (
          <div key={row.translation}>
            <p className="sanctuary-study-label">{row.title}</p>
            <blockquote><p>{row.text}</p></blockquote>
          </div>
        ))}
        <p className="sanctuary-study-note">{study.label}</p>
        {member ? <button type="button" onClick={onAssist} disabled={loading}>Add an assisted study note</button> : null}
        {assist ? <p>{assist}</p> : null}
      </article>
      <div>
        <article className="sanctuary-study-panel">
          <h3>Context and words</h3>
          {study.context.map((row) => (
            <p key={row.title}><span className="sanctuary-study-label">{row.certainty}</span> {row.title}. {row.text}</p>
          ))}
          {study.words.map((row) => (
            <p key={row.id}><span className="sanctuary-study-label">{row.certainty}</span> {row.id}. {row.text}</p>
          ))}
          <h3>Related passages</h3>
          {study.related.map((row) => (
            <p key={row.osis}><Link to={`/search?q=${encodeURIComponent(row.reference)}`}>{row.reference}</Link> {row.text}</p>
          ))}
        </article>
        <form className="sanctuary-study-panel" onSubmit={(event) => { event.preventDefault(); onSave() }}>
          <h3>Save to a notebook</h3>
          <label htmlFor="study-topic">Topic</label>
          <input id="study-topic" value={topic} onChange={(event) => setTopic(event.target.value)} />
          <label htmlFor="study-note">Private note</label>
          <textarea id="study-note" rows={3} value={note} onChange={(event) => setNote(event.target.value)} />
          <button type="submit">Save bookmark</button>
        </form>
      </div>
    </div>
  )
}
