const ATTEMPTS = 32

export function isMissingRpc(error) {
  const code = String(error?.code || '')
  const message = `${error?.message || ''} ${error?.details || ''}`
  return code === 'PGRST202' || /could not find the function|schema cache/i.test(message)
}

export async function compareAndSwapReserve(store, { userId, usageDate, limit }) {
  if (!Number.isInteger(limit) || limit < 1) throw new Error('invalid limit')
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const existing = await store.read(userId, usageDate)
    const count = existing?.count ?? 0
    if (count >= limit) return { allowed: false, count, remaining: 0 }
    if (!existing) {
      const inserted = await store.insertIfAbsent(userId, usageDate, 1)
      if (inserted?.ok) return { allowed: true, count: 1, remaining: limit - 1 }
      continue
    }
    const next = count + 1
    const updated = await store.updateIfCount(userId, usageDate, count, next)
    if (updated?.ok) return { allowed: true, count: next, remaining: Math.max(0, limit - next) }
  }
  throw new Error('usage contention')
}

export async function compareAndSwapRelease(store, userId, usageDate) {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const existing = await store.read(userId, usageDate)
    const count = existing?.count ?? 0
    if (count <= 0) return
    const updated = await store.updateIfCount(userId, usageDate, count, count - 1)
    if (updated?.ok) return
  }
}

export function supabaseUsageStore(admin) {
  return {
    async read(userId, usageDate) {
      const { data, error } = await admin
        .from('ai_usage')
        .select('count')
        .eq('user_id', userId)
        .eq('usage_date', usageDate)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async insertIfAbsent(userId, usageDate, count) {
      const { error } = await admin.from('ai_usage').insert({ user_id: userId, usage_date: usageDate, count })
      if (!error) return { ok: true }
      if (error.code === '23505') return { ok: false }
      throw error
    },
    async updateIfCount(userId, usageDate, expected, next) {
      const { data, error } = await admin
        .from('ai_usage')
        .update({ count: next })
        .eq('user_id', userId)
        .eq('usage_date', usageDate)
        .eq('count', expected)
        .select('count')
      if (error) throw error
      return { ok: Array.isArray(data) && data.length === 1 }
    },
  }
}

function rpcRow(data) {
  if (Array.isArray(data)) return data[0] || null
  return data || null
}

export async function reserveUsage(admin, { userId, limit, usageDate }) {
  const { data, error } = await admin.rpc('reserve_ai_usage', {
    p_user_id: userId,
    p_limit: limit,
    p_usage_date: usageDate,
  })
  if (!error) {
    const row = rpcRow(data)
    if (row && typeof row.allowed === 'boolean') {
      return {
        allowed: row.allowed,
        count: Number(row.count) || 0,
        remaining: Number(row.remaining) || 0,
      }
    }
  } else if (!isMissingRpc(error)) {
    throw error
  }
  return compareAndSwapReserve(supabaseUsageStore(admin), { userId, usageDate, limit })
}

export async function releaseUsage(admin, userId, usageDate) {
  const { error } = await admin.rpc('release_ai_usage', {
    p_user_id: userId,
    p_usage_date: usageDate,
  })
  if (!error) return
  if (!isMissingRpc(error)) throw error
  await compareAndSwapRelease(supabaseUsageStore(admin), userId, usageDate)
}
