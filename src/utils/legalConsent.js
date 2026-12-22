export const LEGAL_ACCEPTED_KEY = 'legalAccepted'
export const LEGACY_LEGAL_KEY = 'abidinganchor-legal-agreed'

const PRESERVED_CONSENT_KEYS = new Set([LEGACY_LEGAL_KEY])

export function shouldClearStorageKey(key) {
  return key.startsWith('abidinganchor') && !PRESERVED_CONSENT_KEYS.has(key)
}

export function readLegalAccepted(storage = globalThis.localStorage) {
  if (!storage) return false
  try {
    if (storage.getItem(LEGAL_ACCEPTED_KEY) === 'true') return true
    if (storage.getItem(LEGACY_LEGAL_KEY) === 'true') {
      storage.setItem(LEGAL_ACCEPTED_KEY, 'true')
      return true
    }
  } catch {
    return false
  }
  return false
}

export function rememberLegalAccepted(storage = globalThis.localStorage) {
  if (!storage) return
  storage.setItem(LEGAL_ACCEPTED_KEY, 'true')
  storage.setItem(LEGACY_LEGAL_KEY, 'true')
}
