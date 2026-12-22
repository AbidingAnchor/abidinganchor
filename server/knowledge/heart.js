import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadLibrary } from './pipeline.js'
import { heartTopics, isCrisisQuestion, matchStudyRoute } from './topics.js'

const libraryDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../data/knowledge/library')
let ready

const CRISIS_NOTICE = 'If you are in danger or thinking about ending your life, contact local emergency services. In the United States, call or text 988. This is not a pastor, counselor, doctor, or emergency service, and it does not speak for God.'
const STUDY_NOTICE = 'This is a study companion. It is not a pastor, counselor, doctor, or emergency service, and these words are not a message from God.'

async function library() {
  if (!ready) ready = loadLibrary(libraryDir)
  return ready
}

export function composeHeart(source, { topic = '', text = '' } = {}) {
  const privateText = String(text || '')
  if (isCrisisQuestion(privateText)) return crisisPayload(source)
  const route = matchStudyRoute(privateText, topic)
  if (!route) {
    return {
      ai: false,
      private: true,
      matched: false,
      crisis: false,
      notice: 'No prepared passage was found, so none is quoted. You can choose a topic or name a verse.',
      scripture: [],
    }
  }
  const record = source.records.find((row) => row.id === route.recordId)
  if (!record) {
    return {
      ai: false,
      private: true,
      matched: false,
      crisis: false,
      notice: 'No prepared passage was found, so none is quoted.',
      scripture: [],
    }
  }
  const scripture = scriptureFor(source, record.osis)
  const followReference = scripture[0]?.reference || ''
  return {
    ai: false,
    private: true,
    matched: true,
    crisis: false,
    topic: route.id,
    label: route.label || record.title,
    notice: STUDY_NOTICE,
    context: record.body,
    reflection: record.reflection || '',
    prayer: record.prayer || '',
    scripture,
    followUp: followReference
      ? `Help me read ${followReference} in its setting, without speaking for God.`
      : 'Help me stay with the passage you already showed, without speaking for God.',
  }
}

export function crisisPayload(source) {
  const scripture = scriptureFor(source, ['Ps.34.18'])
  return {
    ai: false,
    private: true,
    matched: true,
    crisis: true,
    topic: 'crisis',
    label: 'Help right now',
    notice: CRISIS_NOTICE,
    context: 'Psalm 34:18 says the Lord is nigh unto them that are of a broken heart. That is a stored verse, not a private message from God.',
    reflection: 'If you can, tell someone who is with you or call the number above before you try to sort this out alone.',
    prayer: 'God, I am not safe with this by myself. Be near, and bring a person to help.',
    scripture,
    followUp: '',
  }
}

function scriptureFor(source, ids) {
  return (ids || []).map((osis) => source.byOsis?.get(osis)).filter(Boolean).map((verse) => ({
    reference: verse.reference,
    text: verse.text,
    osis: verse.osis,
    translation: 'kjv',
  }))
}

export function heartTopicList() {
  return heartTopics().map((topic) => ({ id: topic.id, label: topic.label }))
}

export async function crisisCompanionReply() {
  const source = await library()
  const crisis = crisisPayload(source)
  const quotes = crisis.scripture.map((verse) => `"${verse.text}" ${verse.reference}`).join('\n\n')
  return {
    reply: [crisis.notice, quotes, crisis.context].filter(Boolean).join('\n\n'),
    citations: crisis.scripture,
  }
}

export async function handleHeartRequest({ method, body = '' }) {
  if (method !== 'GET' && method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  if (method === 'GET') return { status: 200, body: { topics: heartTopicList(), ai: false, private: true } }
  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  if (payload.userId || payload.user_id || payload.messages || payload.journal) {
    return { status: 400, body: { error: 'Personal records are not accepted here.' } }
  }
  const text = String(payload.text || payload.question || '').trim()
  const topic = String(payload.topic || '').trim()
  if (!text && !topic) return { status: 400, body: { error: 'Say what is on your heart, or choose a topic.' } }
  if (text.length > 600) return { status: 400, body: { error: 'Keep this to a few sentences.' } }
  const source = await library()
  const result = composeHeart(source, { topic, text })
  return { status: 200, body: result }
}
