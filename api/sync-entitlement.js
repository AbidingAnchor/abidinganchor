import { handleSyncEntitlement } from '../server/entitlements.js'

export default async function handler(req, res) {
  try {
    const result = await handleSyncEntitlement({
      method: req.method,
      headers: req.headers || {},
      body: req.body,
    })
    res.status(result.status).json(result.body)
  } catch {
    res.status(400).json({ error: 'The store could not be confirmed.' })
  }
}
