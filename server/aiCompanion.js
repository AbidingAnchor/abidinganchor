import { createClient } from '@supabase/supabase-js'
import { metricRowFromProvider } from './aiCost.js'
import { releaseUsage, reserveUsage } from './aiUsage.js'
import { crisisCompanionReply } from './knowledge/heart.js'
import { commitSpend, releaseSpend, reserveSpend } from './knowledge/spend.js'
import { deliverReply, groundSystemPrompt, stagingKnowledgeEnabled } from './knowledge/staging.js'
import { isCrisisQuestion } from './knowledge/topics.js'
import { DAILY_LIMITS, companionDailyLimit } from './membership.js'

const SPEND_HOLD_MICRO = 9000

export { DAILY_LIMITS, companionDailyLimit }

const MAX_MESSAGES = 24
const MAX_MESSAGE_LENGTH = 6000

export async function recordAuthorizedUsage(admin, userId) {
  if (!admin || !userId) return
  await admin.from('ai_logs').insert({ user_id: userId })
}

export function sanitizeDisplayName(value) {
  const first = String(value || '').split(/\s+/)[0] || ''
  const cleaned = first.replace(/[^\p{L}\p{M}'.-]/gu, '').slice(0, 40)
  return cleaned || 'friend'
}

export function validateCompanionMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_MESSAGES) {
    return 'Send a short study question.'
  }
  let expectUser = true
  for (const message of messages) {
    const role = message?.role
    if ((role !== 'user' && role !== 'assistant') || typeof message.content !== 'string') {
      return 'That study request could not be read.'
    }
    const content = message.content.trim()
    if (!content || content.length > MAX_MESSAGE_LENGTH) {
      return 'Keep each study question shorter and try again.'
    }
    if ((role === 'user') !== expectUser) {
      return 'That study request could not be read.'
    }
    expectUser = !expectUser
  }
  if (messages[messages.length - 1].role !== 'user') {
    return 'Send a study question to continue.'
  }
  return ''
}

export function buildCompanionSystemPrompt(displayName) {
  const name = sanitizeDisplayName(displayName)
  return `You are an AI Bible study assistant inside Abiding Anchor. You are software, not a person and not a spiritual authority.

The reader's name is ${name}. Use it only occasionally.

Identity boundaries:
- Never present yourself as Jesus, God, the Holy Spirit, an angel, or a prophet.
- Never say that God told you something, and never offer private revelation.
- Do not pray in God's voice. You may suggest a short prayer the reader can pray themselves.
- If asked who you are, say you are an AI study assistant.

How to answer:
- Keep the reply warm, brief, and in short paragraphs.
- When you use the Bible's wording, put that quotation in straight double quotes and give the reference immediately after it, such as John 3:16.
- After a quotation, begin the explanation with "Study note:" so the reader can tell your interpretation from the quotation.
- Do not invent verses, references, or translations.
- End answers that teach something with a sentence asking the reader to open the passage and test the study note against Scripture.
- Do not cite translation abbreviations.

At the end of a meaningful exchange, add this hidden block on its own line. The app removes it before showing the reply:
[CONVERSATION_SUMMARY]{"summary":"brief summary","last_topic":"main topic","emotional_tone":"struggling|seeking|encouraged|grateful|neutral"}[/CONVERSATION_SUMMARY]`
}

function bearerToken(headers = {}) {
  const raw = headers.authorization || headers.Authorization || ''
  const match = /^Bearer\s+(\S+)$/i.exec(String(raw))
  return match?.[1] || ''
}

function todayUtc() {
  return new Date().toISOString().split('T')[0]
}

async function reserveDailyUsage(admin, userId) {
  const { data: profile, error: profileError } = await admin
    .from('profiles')
    .select('supporter_tier, companion_daily_limit, legacy_cosmetics')
    .eq('id', userId)
    .maybeSingle()
  if (profileError) throw profileError

  const tier = DAILY_LIMITS[profile?.supporter_tier] !== undefined ? profile.supporter_tier : 'free'
  const limit = companionDailyLimit(profile)
  const usageDate = todayUtc()
  const usage = await reserveUsage(admin, { userId, limit, usageDate })
  return { ...usage, limit, tier, usageDate }
}

export async function handleAiCompanionRequest({ method, headers, body, env = process.env }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }

  const token = bearerToken(headers)
  const supabaseUrl = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const serviceKey = env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  const anthropicKey = env.ANTHROPIC_API_KEY
  if (!token) return { status: 401, body: { error: 'Sign in to study with the assistant.' } }
  if (!supabaseUrl || !serviceKey || !anthropicKey) {
    return { status: 503, body: { error: 'The study assistant is unavailable right now.' } }
  }

  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  const invalid = validateCompanionMessages(payload.messages)
  if (invalid) return { status: 400, body: { error: invalid } }

  const admin = createClient(supabaseUrl, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } })
  const { data: userData, error: userError } = await admin.auth.getUser(token)
  if (userError || !userData?.user) return { status: 401, body: { error: 'Sign in to study with the assistant.' } }

  const lastQuestionEarly = payload.messages.filter((message) => message.role === 'user').at(-1)?.content || ''
  if (stagingKnowledgeEnabled(env) && isCrisisQuestion(lastQuestionEarly)) {
    const crisis = await crisisCompanionReply()
    return {
      status: 200,
      body: {
        reply: crisis.reply,
        knowledge: { enabled: true, crisis: true, citations: crisis.citations },
      },
    }
  }

  let usage
  try {
    usage = await reserveDailyUsage(admin, userData.user.id)
  } catch {
    return { status: 503, body: { error: 'The study assistant is unavailable right now.' } }
  }
  if (!usage.allowed) {
    return { status: 429, body: { error: 'Daily study limit reached.', limit: usage.limit, remaining: 0 } }
  }

  let spendHeld = 0
  try {
    const lastQuestion = payload.messages.filter((message) => message.role === 'user').at(-1)?.content || ''
    let system = buildCompanionSystemPrompt(payload.displayName)
    let grounding = null
    if (stagingKnowledgeEnabled(env)) {
      if (!(await reserveSpend(SPEND_HOLD_MICRO, env))) {
        await releaseUsage(admin, userData.user.id, usage.usageDate).catch(() => {})
        return { status: 503, body: { error: 'Study answers are paused because the staging spending limit was reached.' } }
      }
      spendHeld = SPEND_HOLD_MICRO
      grounding = await groundSystemPrompt(system, lastQuestion, payload.messages)
      system = grounding.system
    }
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 1000,
        system,
        messages: payload.messages.map((message) => ({
          role: message.role,
          content: message.content.trim(),
        })),
      }),
    })
    const data = await response.json()
    if (!response.ok) throw new Error('provider')
    if (stagingKnowledgeEnabled(env)) {
      await commitSpend(data?.usage, spendHeld, env)
      spendHeld = 0
    }

    const rawContent = data?.content?.[0]?.text || ''
    const summaryMatch = rawContent.match(/\[CONVERSATION_SUMMARY\]([\s\S]*?)\[\/CONVERSATION_SUMMARY\]/)
    let conversationSummary = null
    if (summaryMatch?.[1]) {
      try {
        const parsed = JSON.parse(summaryMatch[1].trim())
        conversationSummary = {
          summary: String(parsed.summary || '').slice(0, 500),
          last_topic: String(parsed.last_topic || '').slice(0, 120),
          emotional_tone: String(parsed.emotional_tone || 'neutral').slice(0, 40),
        }
      } catch {
        conversationSummary = null
      }
    }
    let reply = rawContent
      .replace(/\n?\[CONVERSATION_SUMMARY\][\s\S]*?\[\/CONVERSATION_SUMMARY\]\n?/g, '')
      .trim()
    if (!reply) throw new Error('empty')
    let knowledge = null
    if (grounding?.enabled) {
      const delivered = deliverReply(grounding.library, reply, grounding.hits, lastQuestion)
      reply = delivered.reply
      knowledge = { enabled: true, replaced: delivered.replaced, citations: delivered.validation.citations }
    }
    const metrics = metricRowFromProvider(data, {
      userId: userData.user.id,
      messageCount: payload.messages.length,
    })
    if (metrics) {
      await admin.from('ai_request_metrics').insert(metrics).then(() => {}, () => {})
    }
    await recordAuthorizedUsage(admin, userData.user.id).catch(() => {})
    const body = { reply, conversationSummary, remaining: usage.remaining, limit: usage.limit }
    if (knowledge) body.knowledge = knowledge
    return { status: 200, body }
  } catch {
    if (spendHeld) await releaseSpend(spendHeld, env)
    await releaseUsage(admin, userData.user.id, usage.usageDate).catch(() => {})
    return { status: 502, body: { error: 'The study note did not come back. Please try again.' } }
  }
}
