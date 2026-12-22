import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  companionDailyLimit,
  grantedCompanionLimit,
  LEGACY_DAILY_LIMITS,
  NEW_DAILY_LIMITS,
} from './membership.js'
import { grantPatch, storeEntitlementDecision } from './billing.js'
import { studyAccess } from './studyStudio.js'

const root = new URL('../', import.meta.url)
const read = (path) => readFileSync(new URL(path, root), 'utf8')

test('new memberships publish 5, 20, and 20 Companion messages', () => {
  assert.deepEqual(NEW_DAILY_LIMITS, { free: 5, monthly: 20, lifetime: 20 })
  assert.equal(companionDailyLimit({ supporter_tier: 'free' }), 5)
  assert.equal(companionDailyLimit({ supporter_tier: 'monthly' }), 20)
  assert.equal(companionDailyLimit({ supporter_tier: 'lifetime' }), 20)
  assert.equal(companionDailyLimit({ supporter_tier: 'free', is_founding_member: true }), 5)
})

test('grandfathered purchases keep 50 and 200 without being overwritten', () => {
  assert.equal(companionDailyLimit({
    supporter_tier: 'monthly',
    companion_daily_limit: 50,
    legacy_cosmetics: true,
  }), 50)
  assert.equal(companionDailyLimit({
    supporter_tier: 'lifetime',
    companion_daily_limit: 200,
    legacy_cosmetics: true,
  }), 200)
  assert.equal(grantedCompanionLimit('lifetime', {
    supporter_tier: 'monthly',
    companion_daily_limit: 50,
    legacy_cosmetics: true,
  }), 50)
  assert.equal(grantedCompanionLimit('monthly', { supporter_tier: 'free' }), 20)
  assert.deepEqual(LEGACY_DAILY_LIMITS, { monthly: 50, lifetime: 200 })
})

test('a new grant writes the published allowance and leaves founder fields alone', () => {
  assert.deepEqual(grantPatch('monthly', { supporter_tier: 'free', is_founding_member: true }), {
    supporter_tier: 'monthly',
    is_supporter: true,
    companion_daily_limit: 20,
  })
  const restore = storeEntitlementDecision({
    supporter_tier: 'lifetime',
    companion_daily_limit: 200,
    legacy_cosmetics: true,
    is_founding_member: true,
    name_color: '#ffd700',
    profile_border: 'crown',
  }, { tier: 'lifetime', monthlyExpired: false })
  assert.equal(restore.reason, 'already-granted')
  assert.equal(studyAccess({ supporter_tier: 'free', is_founding_member: true }).member, true)
  assert.equal(studyAccess({ supporter_tier: 'monthly' }).companionLimit, 20)
  assert.equal(studyAccess({
    supporter_tier: 'lifetime',
    companion_daily_limit: 200,
    legacy_cosmetics: true,
  }).companionLimit, 200)
})

test('the staging membership migration grandfathers purchases and protects new columns', () => {
  const sql = read('supabase/migrations/20261218230000_membership_allowances.sql')
  assert.match(sql, /companion_daily_limit/)
  assert.match(sql, /legacy_cosmetics/)
  assert.match(sql, /when supporter_tier = 'monthly' then 50/)
  assert.match(sql, /when supporter_tier = 'lifetime' then 200/)
  assert.match(sql, /where companion_daily_limit is null/)
  assert.match(sql, /new.companion_daily_limit := old.companion_daily_limit/)
  assert.match(sql, /new.legacy_cosmetics := old.legacy_cosmetics/)
  assert.match(sql, /revoke update \(companion_daily_limit, legacy_cosmetics\)/)
  assert.doesNotMatch(sql, /trjnpqwcvfgiwypjzbjn/)
})
