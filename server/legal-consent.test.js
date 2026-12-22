import test from 'node:test'
import assert from 'node:assert/strict'
import { readLegalAccepted, rememberLegalAccepted, shouldClearStorageKey } from '../src/utils/legalConsent.js'

function memory(seed = {}) {
  const data = new Map(Object.entries(seed))
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
  }
}

test('an earlier consent record is kept and does not ask again', () => {
  const storage = memory({ 'abidinganchor-legal-agreed': 'true' })
  assert.equal(readLegalAccepted(storage), true)
  assert.equal(storage.getItem('legalAccepted'), 'true')
  assert.equal(storage.getItem('abidinganchor-legal-agreed'), 'true')
  assert.equal(readLegalAccepted(storage), true)
})

test('sign-out storage cleanup leaves both consent records', () => {
  const storage = memory()
  rememberLegalAccepted(storage)
  const keys = ['abidinganchor-legal-agreed', 'legalAccepted', 'abidinganchor-user-note', 'theme']
  const removed = keys.filter((key) => shouldClearStorageKey(key))
  assert.deepEqual(removed, ['abidinganchor-user-note'])
})

test('a missing consent record still needs a choice', () => {
  assert.equal(readLegalAccepted(memory()), false)
})
