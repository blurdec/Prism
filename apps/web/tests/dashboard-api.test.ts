import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { createSettingsRateLimiter, readSettingsRequest } from '../lib/dashboard/settings-request'

const guildId = '1100000000000000002'
const jsonRequest = (body: string) => new Request('https://example.test/api/dashboard/settings', { method: 'PATCH', body })

test('settings parser accepts an exact patch envelope without accepting empty or extra fields', async () => {
  const body = { guildId, changes: { musicEnabled: true } }
  assert.deepEqual(await readSettingsRequest(jsonRequest(JSON.stringify(body))), { body })
  assert.deepEqual(await readSettingsRequest(jsonRequest(JSON.stringify({ ...body, extra: true }))), { error: 'invalid_request' })
  assert.deepEqual(await readSettingsRequest(jsonRequest(JSON.stringify({ ...body, guildId: '' }))), { error: 'invalid_request' })
  assert.deepEqual(await readSettingsRequest(jsonRequest('[]')), { error: 'invalid_request' })
  assert.deepEqual(await readSettingsRequest(jsonRequest('')), { error: 'invalid_request' })
})

test('settings body is bounded even when it has no Content-Length header', async () => {
  assert.deepEqual(await readSettingsRequest(jsonRequest(' '.repeat(2049))), { error: 'request_too_large' })
  const declared = new Request('https://example.test/api/dashboard/settings', {
    method: 'PATCH', headers: { 'content-length': '2049' }, body: '{}',
  })
  assert.deepEqual(await readSettingsRequest(declared), { error: 'request_too_large' })
})

test('rate limiter isolates sessions, rejects requests past the budget and expires a full table', () => {
  const retryAfter = createSettingsRateLimiter(2, 60_000, 2)
  assert.equal(retryAfter('one', 1000), null)
  assert.equal(retryAfter('one', 1000), null)
  assert.equal(retryAfter('two', 1000), null)
  assert.equal(retryAfter('one', 11_100), 50)
  assert.equal(retryAfter('three', 35_000), 26)
  assert.equal(retryAfter('three', 61_000), null)
  assert.equal(retryAfter('one', 61_000), null)
})

test('Next route guards and cookies pass server-only integration checks', () => {
  execFileSync(process.execPath, ['--conditions=react-server', '--import=tsx', '--test', 'tests/security-routes.integration.ts'], {
    cwd: fileURLToPath(new URL('..', import.meta.url)), timeout: 20_000, stdio: 'pipe',
  })
})
