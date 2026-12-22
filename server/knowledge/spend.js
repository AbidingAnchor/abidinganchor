import { closeSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { createClient } from '@supabase/supabase-js'

/** Persistent spend meter. File ledger is for tests. Shared database ledger is for servers. */
export function spendLedgerPath(env = process.env) {
  if (env && Object.prototype.hasOwnProperty.call(env, 'KNOWLEDGE_SPEND_LEDGER')) {
    return env.KNOWLEDGE_SPEND_LEDGER || ''
  }
  const base = process.env.LOCALAPPDATA || process.env.HOME || process.cwd()
  return path.join(base, 'AbidingAnchor-containment', 'knowledge-spend.json')
}

export function spendLimitMicro(env = process.env) {
  const usd = Number(env.KNOWLEDGE_SPEND_LIMIT_USD)
  const limit = Number.isFinite(usd) && usd >= 0 ? usd : 1
  return Math.round(limit * 1_000_000)
}

function usesFileLedger(env = process.env) {
  if (env && Object.prototype.hasOwnProperty.call(env, 'KNOWLEDGE_SPEND_LEDGER')) return true
  return !(env?.SUPABASE_SERVICE_KEY || env?.SUPABASE_SERVICE_ROLE_KEY)
}

function emptyLedger() {
  return { spentMicro: 0, heldMicro: 0 }
}

function readLedger(file) {
  if (!file) return emptyLedger()
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'))
    return {
      spentMicro: Math.max(0, Number(raw.spentMicro) || 0),
      heldMicro: Math.max(0, Number(raw.heldMicro) || 0),
    }
  } catch {
    return emptyLedger()
  }
}

function writeLedger(file, ledger) {
  if (!file) return
  mkdirSync(path.dirname(file), { recursive: true })
  const tmp = `${file}.${process.pid}.tmp`
  writeFileSync(tmp, JSON.stringify({ ...ledger, updatedAt: new Date().toISOString() }))
  renameSync(tmp, file)
}

function withLedger(file, fn) {
  if (!file) return fn(emptyLedger(), () => {})
  mkdirSync(path.dirname(file), { recursive: true })
  const lock = `${file}.lock`
  const started = Date.now()
  let fd
  while (!fd) {
    try {
      fd = openSync(lock, 'wx')
    } catch (error) {
      if (error.code !== 'EEXIST' || Date.now() - started > 3000) throw error
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15)
    }
  }
  try {
    return fn(readLedger(file), (ledger) => writeLedger(file, ledger))
  } finally {
    closeSync(fd)
    try {
      unlinkSync(lock)
    } catch {
      /* a restart may remove the lock */
    }
  }
}

function adminClient(env = process.env) {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const key = env.SUPABASE_SERVICE_KEY || env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !key) return null
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

async function readSharedLedger(env) {
  const admin = adminClient(env)
  if (!admin) return emptyLedger()
  const { data, error } = await admin.rpc('read_ai_spend')
  if (error) throw error
  const row = Array.isArray(data) ? data[0] : data
  return {
    spentMicro: Math.max(0, Number(row?.spent_micro) || 0),
    heldMicro: Math.max(0, Number(row?.held_micro) || 0),
  }
}

export async function circuitStatus(env = process.env) {
  const ledger = usesFileLedger(env) ? readLedger(spendLedgerPath(env)) : await readSharedLedger(env)
  const limitMicro = spendLimitMicro(env)
  const forced = String(env.KNOWLEDGE_CIRCUIT || '').toLowerCase() === 'open'
  const open = forced || ledger.spentMicro + ledger.heldMicro >= limitMicro
  return {
    open,
    forced,
    persisted: true,
    shared: !usesFileLedger(env),
    spentMicro: ledger.spentMicro,
    heldMicro: ledger.heldMicro,
    spentUsd: ledger.spentMicro / 1_000_000,
    limitMicro,
    limitUsd: limitMicro / 1_000_000,
  }
}

export async function circuitAllows(env = process.env) {
  return !(await circuitStatus(env)).open
}

export function usageMicro(usage) {
  const input = Number(usage?.input_tokens) || 0
  const output = Number(usage?.output_tokens) || 0
  return input * 1 + output * 5
}

export async function reserveSpend(estimateMicro, env = process.env) {
  const estimate = Math.max(1, Math.round(Number(estimateMicro) || 0))
  if (String(env.KNOWLEDGE_CIRCUIT || '').toLowerCase() === 'open') return false
  if (usesFileLedger(env)) {
    const file = spendLedgerPath(env)
    return withLedger(file, (ledger, write) => {
      if (ledger.spentMicro + ledger.heldMicro + estimate > spendLimitMicro(env)) return false
      write({ spentMicro: ledger.spentMicro, heldMicro: ledger.heldMicro + estimate })
      return true
    })
  }
  const admin = adminClient(env)
  if (!admin) return false
  const { data, error } = await admin.rpc('reserve_ai_spend', {
    estimate,
    limit_micro: spendLimitMicro(env),
  })
  if (error) return false
  return data === true
}

export async function releaseSpend(estimateMicro, env = process.env) {
  const estimate = Math.max(0, Math.round(Number(estimateMicro) || 0))
  if (usesFileLedger(env)) {
    const file = spendLedgerPath(env)
    withLedger(file, (ledger, write) => {
      write({ spentMicro: ledger.spentMicro, heldMicro: Math.max(0, ledger.heldMicro - estimate) })
    })
    return
  }
  const admin = adminClient(env)
  if (!admin) return
  await admin.rpc('release_ai_spend', { estimate })
}

export async function commitSpend(usage, estimateMicro = 0, env = process.env) {
  const actual = usageMicro(usage)
  const estimate = Math.max(0, Math.round(Number(estimateMicro) || 0))
  if (usesFileLedger(env)) {
    const file = spendLedgerPath(env)
    withLedger(file, (ledger, write) => {
      write({
        spentMicro: ledger.spentMicro + actual,
        heldMicro: Math.max(0, ledger.heldMicro - estimate),
      })
    })
    return { micro: actual, ...(await circuitStatus(env)) }
  }
  const admin = adminClient(env)
  if (admin) await admin.rpc('commit_ai_spend', { actual, estimate })
  return { micro: actual, ...(await circuitStatus(env)) }
}

export async function recordProviderSpend(usage, env = process.env) {
  return commitSpend(usage, 0, env)
}

export async function clearSpendHold(env = process.env) {
  if (usesFileLedger(env)) {
    const file = spendLedgerPath(env)
    withLedger(file, (ledger, write) => {
      write({ spentMicro: ledger.spentMicro, heldMicro: 0 })
    })
    return
  }
  const status = await circuitStatus(env)
  if (status.heldMicro) await releaseSpend(status.heldMicro, env)
}

export function resetSpendMeter(env = process.env) {
  const file = spendLedgerPath(env)
  if (file) writeLedger(file, emptyLedger())
}
