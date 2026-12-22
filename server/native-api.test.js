import test from 'node:test'
import assert from 'node:assert/strict'
import { looksLikeHtml, parseApiPayload } from '../src/utils/apiJson.js'
import { assertSeparatedApiBase } from '../src/utils/apiUrl.js'
import { verifyAndroidProductionConfig } from '../src/utils/androidProductionConfig.js'

test('HTML API responses are rejected', () => {
  assert.equal(looksLikeHtml('<!doctype html><html></html>', 'text/html'), true)
  assert.throws(() => parseApiPayload('<!doctype html>', 'text/html'), /usable response/)
  assert.throws(() => parseApiPayload('<html>app</html>', ''), /usable response/)
})

test('JSON API responses are accepted', () => {
  assert.deepEqual(parseApiPayload('{"ok":true}', 'application/json'), { ok: true })
  assert.deepEqual(parseApiPayload({ ok: true, topics: [] }, 'application/json'), { ok: true, topics: [] })
})

test('staging and production API bases stay separated', () => {
  assert.equal(assertSeparatedApiBase('http://10.0.2.2:5180', 'staging'), 'http://10.0.2.2:5180')
  assert.throws(() => assertSeparatedApiBase('https://abidinganchor.com', 'staging'), /production/)
  assert.throws(() => assertSeparatedApiBase('http://10.0.2.2:5180', 'production'), /staging/)
})


test('production Android accepts only the linked environment and public anon key', () => {
  const claims = (role, ref) => 'header.' + Buffer.from(JSON.stringify({ role, ref })).toString('base64url') + '.signature'
  const ref = 'trjnpqwcvfgiwypjzbjn'
  const production = {
    VITE_APP_ENV: 'production',
    VITE_NATIVE_API_BASE: 'https://www.abidinganchor.com',
    VITE_SUPABASE_URL: 'https://trjnpqwcvfgiwypjzbjn.supabase.co',
    VITE_SUPABASE_ANON_KEY: claims('anon', ref),
  }
  assert.doesNotThrow(() => verifyAndroidProductionConfig(production))
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_APP_ENV: 'staging' }), /production/)
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_NATIVE_API_BASE: 'https://staging.example' }), /production/)
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_SUPABASE_URL: 'https://afxnrmejeynwnqimokve.supabase.co' }), /Supabase/)
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_SUPABASE_ANON_KEY: claims('anon', 'wrong-project') }), /public anon/)
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_SUPABASE_ANON_KEY: claims('service_role', ref) }), /public anon/)
  assert.throws(() => verifyAndroidProductionConfig({ ...production, VITE_REVENUECAT_SECRET_API_KEY: 'fixture' }), /unexpected/)
  assert.throws(() => assertSeparatedApiBase('https://staging.example', 'production'), /production/)
  assert.throws(() => assertSeparatedApiBase('https://abidinganchor.com', 'production'), /production/)
})
