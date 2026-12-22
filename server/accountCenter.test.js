import test from 'node:test'
import assert from 'node:assert/strict'
import { handleAccountDelete, handleAccountExport, handleManageSubscription } from './accountCenter.js'

const user = { id: '11111111-1111-1111-1111-111111111111', email: 'delete.me@example.invalid' }

function authorize(tier) {
  const deleted = { called: false }
  const admin = {
    auth: { admin: { async deleteUser() { deleted.called = true; return { error: null } } } },
    from() {
      return {
        select() {
          return { eq() { return { async maybeSingle() { return { data: { supporter_tier: tier }, error: null } } } } }
        },
      }
    },
  }
  return { deleted, authorize: async () => ({ admin, user }) }
}

test('export without a session is refused', async () => {
  const result = await handleAccountExport({ method: 'POST', headers: {}, env: {} })
  assert.equal(result.status, 503)
})

test('monthly deletion waits for a Play cancellation confirmation', async () => {
  const gate = authorize('monthly')
  let listed = 0
  const result = await handleAccountDelete({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { confirm: 'DELETE' },
    env: {},
    authorize: gate.authorize,
    stripe: { customers: { async list() { listed += 1; return { data: [] } } } },
  })
  assert.equal(result.status, 409)
  assert.equal(result.body.code, 'play_cancel_required')
  assert.equal(listed, 0)
  assert.equal(gate.deleted.called, false)
})

test('a Stripe cancellation failure leaves the account in place', async () => {
  const gate = authorize('monthly')
  const result = await handleAccountDelete({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { confirm: 'DELETE', playAcknowledged: true },
    env: {},
    authorize: gate.authorize,
    stripe: {
      customers: { async list() { throw new Error('stripe down') } },
      subscriptions: { async list() { return { data: [] } }, async cancel() {} },
    },
  })
  assert.equal(result.status, 503)
  assert.equal(gate.deleted.called, false)
})

test('a confirmed deletion cancels the Stripe subscription before the account is removed', async () => {
  const gate = authorize('free')
  const canceled = []
  const result = await handleAccountDelete({
    method: 'POST',
    headers: { authorization: 'Bearer token' },
    body: { confirm: 'DELETE' },
    env: {},
    authorize: gate.authorize,
    stripe: {
      customers: { async list() { return { data: [{ id: 'cus_test' }] } } },
      subscriptions: {
        async list({ status }) { return { data: status === 'active' ? [{ id: 'sub_test' }] : [] } },
        async cancel(id) { canceled.push(id) },
      },
    },
  })
  assert.deepEqual(canceled, ['sub_test'])
  assert.equal(gate.deleted.called, true)
  assert.equal(result.status, 200)
})

test('subscription cancel does not run without a session', async () => {
  const result = await handleManageSubscription({
    method: 'POST',
    headers: {},
    body: { action: 'cancel' },
    env: {},
    stripe: { customers: { async list() { throw new Error('should not run') } } },
  })
  assert.equal(result.status, 503)
})
