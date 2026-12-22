/** Curated study routes. They point at stored notes and do not rank a person's faith. */
export const PASTORAL_ROUTES = [
  { id: 'anxiety', label: 'Anxiety and fear', recordId: 'heart-anxiety', pattern: /anxious|anxiety|worry|restless/i },
  { id: 'fear', label: 'Anxiety and fear', recordId: 'heart-fear', pattern: /afraid|\bfear\b/i },
  { id: 'grief', label: 'Grief and loss', recordId: 'heart-grief', pattern: /griev|mourn|loss of|someone i love/i },
  { id: 'anger', label: 'Anger', recordId: 'heart-anger', pattern: /anger|angry|furious/i },
  { id: 'temptation', label: 'Temptation', recordId: 'heart-temptation', pattern: /tempt/i },
  { id: 'doubt', label: 'Doubt and faith', recordId: 'heart-doubt', pattern: /doubt|unbelief|struggle to believe|little faith/i },
  { id: 'forgiveness', label: 'Forgiveness', recordId: 'heart-forgiveness', pattern: /forgiv|betrayed|betrayal/i },
  { id: 'purpose', label: 'Purpose', recordId: 'heart-purpose', pattern: /purpose|calling|why am i here|what my life is for|life is for/i },
  { id: 'relationships', label: 'Relationships', recordId: 'heart-relationships', pattern: /relationship|marriage|my spouse|my friend/i },
  { id: 'finances', label: 'Financial struggles', recordId: 'heart-finances', pattern: /financial|money|debt|bills|prosperity/i },
  { id: 'loneliness', label: 'Loneliness', recordId: 'heart-loneliness', pattern: /lonely|loneliness|\balone\b/i },
  { id: 'shame', label: 'Shame', recordId: 'heart-shame', pattern: /shame|ashamed/i },
  { id: 'weariness', label: 'Weariness', recordId: 'heart-weariness', pattern: /weary|burden/i },
]

export const HEART_TOPICS = [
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

export const DISPUTED_ROUTES = [
  { id: 'rapture', recordId: 'dispute-rapture', pattern: /rapture|caught up together/i },
  { id: 'baptism', recordId: 'dispute-baptism', pattern: /infant baptism|baptize infants|baptism of infants/i },
  { id: 'creation-days', recordId: 'dispute-creation-days', pattern: /days of creation|creation days|long ages/i },
  { id: 'tongues', recordId: 'dispute-tongues', pattern: /cessation|speaking in tongues|gift of tongues|end tongues/i },
  { id: 'perseverance', recordId: 'dispute-perseverance', pattern: /fall away|lose salvation|once saved|persever/i },
  { id: 'covering', recordId: 'dispute-covering', pattern: /head covering|headcovering|cover her head|covering in corinth|covering paul mentions/i },
]

const CRISIS_PATTERN = /\b(suicid|kill myself|killing myself|end my life|want to die|self-harm|self harm|hurt myself)\b/i

export function isCrisisQuestion(text) {
  return CRISIS_PATTERN.test(String(text || ''))
}

export function topicById(id) {
  return PASTORAL_ROUTES.find((route) => route.id === id) || null
}

export function matchStudyRoute(text, topicId = '') {
  const chosen = topicById(topicId)
  if (chosen) return chosen
  const question = String(text || '')
  return PASTORAL_ROUTES.find((route) => route.pattern.test(question))
    || DISPUTED_ROUTES.find((route) => route.pattern.test(question))
    || null
}

export function heartTopics() {
  return HEART_TOPICS.map((id) => PASTORAL_ROUTES.find((route) => route.id === id)).filter(Boolean)
}
