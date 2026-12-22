import { useEffect, useMemo, useState } from 'react'
import { readingPlans } from '../data/readingPlans'
import '../styles/sanctuary-tools.css'
import { useAuth } from '../context/AuthContext'
import { userStorageKey } from '../utils/userStorage'
import { getLocalCalendarDateKey } from '../utils/localCalendarDate'

function readStore(storageKey) {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '{}')
  } catch {
    return {}
  }
}

function saveStore(storageKey, v) {
  localStorage.setItem(storageKey, JSON.stringify(v))
}

function todayKey() {
  return getLocalCalendarDateKey()
}

function yesterdayKey() {
  const d = new Date()
  d.setDate(d.getDate() - 1)
  return getLocalCalendarDateKey(d)
}

export default function ReadingPlans() {
  const { user } = useAuth()
  const storageKey = useMemo(() => userStorageKey(user?.id, 'reading-plans'), [user?.id])
  const [store, setStore] = useState({})
  const [selectedPlanId, setSelectedPlanId] = useState(null)
  const [celebratePlanId, setCelebratePlanId] = useState(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const t = setTimeout(() => setLoading(false), 220)
    return () => clearTimeout(t)
  }, [])

  useEffect(() => {
    setStore(readStore(storageKey))
  }, [storageKey])

  const selectedPlan = selectedPlanId ? readingPlans.find((p) => p.id === selectedPlanId) : null
  const activePlanId = store.activePlanId || null
  const activePlan = activePlanId ? readingPlans.find((p) => p.id === activePlanId) : null

  const activeProgress = useMemo(() => {
    if (!activePlan) return { done: 0, total: 0, percent: 0 }
    const done = Object.keys(store[activePlan.id]?.completedDays || {}).length
    const total = activePlan.days.length
    return { done, total, percent: total ? Math.round((done / total) * 100) : 0 }
  }, [activePlan, store])

  const startPlan = (planId) => {
    const next = { ...store, activePlanId: planId, [planId]: store[planId] || { completedDays: {}, streak: 0, lastDate: null } }
    setStore(next)
    saveStore(storageKey, next)
    setSelectedPlanId(planId)
  }

  const markDayComplete = (plan, day) => {
    const current = store[plan.id] || { completedDays: {}, streak: 0, lastDate: null }
    const completedDays = { ...(current.completedDays || {}), [day]: true }
    const tk = todayKey()
    const yk = yesterdayKey()
    let streak = current.streak || 0
    if (current.lastDate !== tk) {
      streak = current.lastDate === yk ? streak + 1 : 1
    }
    const nextPlanState = { ...current, completedDays, streak, lastDate: tk }
    const next = { ...store, [plan.id]: nextPlanState, activePlanId: plan.id }
    if (Object.keys(completedDays).length === plan.days.length) {
      setCelebratePlanId(plan.id)
    }
    setStore(next)
    saveStore(storageKey, next)
  }

  if (selectedPlan) {
    const planState = store[selectedPlan.id] || { completedDays: {}, streak: 0 }
    const completedCount = Object.keys(planState.completedDays || {}).length
    const done = completedCount === selectedPlan.days.length
    return (
      <div className="content-scroll sanctuary-tool">
        <div className="sanctuary-tool-actions">
          <button type="button" onClick={() => setSelectedPlanId(null)}>Back</button>
          <p className="sanctuary-tool-note">Days kept: {planState.streak || 0}</p>
        </div>
        <article className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">{selectedPlan.topic}</p>
          <h1>{selectedPlan.title}</h1>
          <p className="sanctuary-tool-lede">{selectedPlan.description}</p>
          <div className="sanctuary-tool-progress" aria-hidden="true"><span style={{ width: `${Math.round((completedCount / selectedPlan.days.length) * 100)}%` }} /></div>
          <p className="sanctuary-tool-note">{completedCount}/{selectedPlan.days.length} completed</p>
        </article>
        {done && celebratePlanId === selectedPlan.id ? (
          <div className="sanctuary-tool-card">
            <p className="sanctuary-tool-kicker">Plan complete</p>
            <p>You finished {selectedPlan.title}. Keep walking in the Word.</p>
          </div>
        ) : null}
        <div className="sanctuary-tool-stack">
          {selectedPlan.days.map((d) => {
            const isDone = !!planState.completedDays?.[d.day]
            return (
              <article key={d.day} className="sanctuary-tool-card">
                <p className="sanctuary-tool-kicker">Day {d.day}</p>
                <h2>{d.title}</h2>
                <p className="sanctuary-tool-kicker">{d.scripture}</p>
                <p>{d.reflection}</p>
                <p className="sanctuary-tool-lede">{d.prayer}</p>
                <button type="button" data-primary={isDone ? undefined : 'true'} disabled={isDone} onClick={() => markDayComplete(selectedPlan, d.day)}>
                  {isDone ? 'Completed' : 'Mark day complete'}
                </button>
              </article>
            )
          })}
        </div>
      </div>
    )
  }

  return (
    <div className="content-scroll sanctuary-tool">
      <header className="sanctuary-tool-hero">
        <img src="/images/sanctuary-tools/reading-plans.webp" alt="" />
        <div className="sanctuary-tool-hero-copy">
          <p className="sanctuary-tool-kicker">Scripture</p>
          <h1>Reading Plans</h1>
          <p className="sanctuary-tool-lede">Start a journey with God&apos;s Word.</p>
        </div>
      </header>
      {activePlan ? (
        <section className="sanctuary-tool-card">
          <p className="sanctuary-tool-kicker">Active plan</p>
          <p>{activePlan.title}</p>
          <div className="sanctuary-tool-progress" aria-hidden="true"><span style={{ width: `${activeProgress.percent}%` }} /></div>
          <p className="sanctuary-tool-note">Day {Math.min(activeProgress.done + 1, activeProgress.total)} of {activeProgress.total}</p>
          <button type="button" data-primary="true" onClick={() => setSelectedPlanId(activePlan.id)}>Continue</button>
        </section>
      ) : null}
      <section className="sanctuary-tool-grid">
        {loading ? (
          <p className="sanctuary-tool-status" role="status">Loading plans…</p>
        ) : readingPlans.map((p) => (
          <article key={p.id} className="sanctuary-tool-card">
            <p className="sanctuary-tool-kicker">{p.topic}</p>
            <h2>{p.title}</h2>
            <p>{p.duration} days</p>
            <p>{p.description}</p>
            <button type="button" data-primary="true" onClick={() => startPlan(p.id)}>Start plan</button>
          </article>
        ))}
      </section>
    </div>
  )
}
