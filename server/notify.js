import { requireUser } from './requireUser.js'

const CHANNELS = {
  feedback: 'DISCORD_FEEDBACK_WEBHOOK_URL',
  report: 'DISCORD_REPORT_WEBHOOK_URL',
}

export function discordWebhook(env, channel) {
  const name = CHANNELS[channel]
  const url = name ? env?.[name] : ''
  if (!url) return ''
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'https:' || parsed.hostname !== 'discord.com') return ''
    if (!parsed.pathname.startsWith('/api/webhooks/')) return ''
    return url
  } catch {
    return ''
  }
}

export async function handleNotify({ method, headers, body, env = process.env, fetchImpl = fetch }) {
  if (method !== 'POST') return { status: 405, body: { error: 'Method not allowed' } }
  const auth = await requireUser(headers, env)
  if (auth.error) return auth.error

  const payload = typeof body === 'string' ? JSON.parse(body || '{}') : (body || {})
  const channel = payload.channel === 'report' ? 'report' : payload.channel === 'feedback' ? 'feedback' : ''
  const webhook = discordWebhook(env, channel)
  if (!webhook) return { status: 503, body: { error: 'Messages are unavailable right now.' } }

  const text = String(payload.text || '').trim().slice(0, 1800)
  if (!text) return { status: 400, body: { error: 'Write a short message first.' } }

  const response = await fetchImpl(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: text }),
  })
  if (!response.ok) return { status: 502, body: { error: 'The message could not be delivered.' } }
  return { status: 200, body: { ok: true } }
}
