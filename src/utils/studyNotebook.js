/** Private Study Studio notes. They stay in the signed-in browser profile. */
export function emptyStudio() {
  return { notebooks: [], plans: [], opened: {}, history: [], updatedAt: null }
}

function mergeById(left, right, stamp) {
  const map = new Map()
  for (const item of [...(left || []), ...(right || [])]) {
    if (!item?.id) continue
    const previous = map.get(item.id)
    if (!previous || String(stamp(item) || '') >= String(stamp(previous) || '')) map.set(item.id, item)
  }
  return [...map.values()]
}

export function mergeDocuments(local, remote) {
  const notebooks = mergeById(local?.notebooks, remote?.notebooks, (item) => item.savedAt).slice(0, 80)
  const plans = mergeById(local?.plans, remote?.plans, (item) => item.updatedAt || item.savedAt).slice(0, 12)
  const opened = {}
  for (const source of [local?.opened, remote?.opened]) {
    for (const [id, days] of Object.entries(source || {})) {
      opened[id] = [...new Set([...(opened[id] || []), ...(Array.isArray(days) ? days : [])])].slice(0, 31)
    }
  }
  const history = mergeById(local?.history, remote?.history, (item) => item.openedAt)
    .sort((a, b) => String(b.openedAt || '').localeCompare(String(a.openedAt || '')))
    .slice(0, 24)
  return { notebooks, plans, opened, history, updatedAt: new Date().toISOString() }
}

export function readStudio(storage, userId) {
  if (!storage || !userId) return emptyStudio()
  try {
    const parsed = JSON.parse(storage.getItem(storageKey(userId)) || '')
    if (!parsed || typeof parsed !== 'object') return emptyStudio()
    return {
      notebooks: Array.isArray(parsed.notebooks) ? parsed.notebooks : [],
      plans: Array.isArray(parsed.plans) ? parsed.plans : [],
      opened: parsed.opened && typeof parsed.opened === 'object' ? parsed.opened : {},
      history: Array.isArray(parsed.history) ? parsed.history : [],
      updatedAt: parsed.updatedAt || null,
    }
  } catch {
    return emptyStudio()
  }
}

export function writeStudio(storage, userId, state) {
  if (!storage || !userId) return
  storage.setItem(storageKey(userId), JSON.stringify(state))
}

export function savePlan(state, plan) {
  const saved = { ...plan, updatedAt: plan.updatedAt || new Date().toISOString() }
  const plans = [saved, ...(state.plans || []).filter((item) => item.id !== saved.id)].slice(0, 12)
  return { ...state, plans }
}

export function rememberStudy(state, entry) {
  const item = {
    id: String(entry.id || ''),
    title: String(entry.title || 'Study').slice(0, 80),
    kind: entry.kind === 'plan' ? 'plan' : 'study',
    reference: String(entry.reference || '').slice(0, 80),
    openedAt: new Date().toISOString(),
  }
  if (!item.id) return state
  const history = [item, ...(state.history || []).filter((row) => row.id !== item.id)].slice(0, 24)
  return { ...state, history }
}

export function openDay(state, planId, day) {
  const current = new Set(state.opened?.[planId] || [])
  current.add(day)
  return { ...state, opened: { ...state.opened, [planId]: [...current] } }
}

export function saveBookmark(state, { topic, reference, text, note }) {
  const entry = {
    id: `${Date.now()}`,
    topic: String(topic || 'General').slice(0, 60),
    reference: String(reference || '').slice(0, 80),
    text: String(text || '').slice(0, 800),
    note: String(note || '').slice(0, 800),
    savedAt: new Date().toISOString(),
  }
  return { ...state, notebooks: [entry, ...(state.notebooks || [])].slice(0, 80) }
}

function storageKey(userId) {
  return `abiding-anchor:${userId}:study-studio`
}
