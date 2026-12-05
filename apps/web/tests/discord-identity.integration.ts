import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DiscordRequestError, discordFailure, discordFailureResponse, forgetDiscordIdentity, readDiscordIdentity } from '../lib/dashboard/discord'

// Every Discord call is stubbed: these tests never reach discord.com.
const user = { id: '1100000000000000003', username: 'fixture' }
const guilds = [{ id: '1100000000000000002', name: 'Fixture server', permissions: '32' }]

function discordStub(t: { mock: { method: typeof import('node:test').mock.method } }, reply: (url: string) => Response | Promise<Response>) {
  return t.mock.method(globalThis, 'fetch', async (url: URL | string) => reply(String(url)))
}

test('concurrent page and API requests for one viewer make one pair of Discord calls', async t => {
  const fetchStub = discordStub(t, url => Response.json(url.endsWith('/users/@me') ? user : guilds))
  const results = await Promise.all(Array.from({ length: 5 }, () => readDiscordIdentity('test-dedupe-token')))
  assert.equal(fetchStub.mock.callCount(), 2)
  assert.ok(results.every(result => result.viewer.id === user.id && result.guilds.length === 1))
  await readDiscordIdentity('test-dedupe-token')
  assert.equal(fetchStub.mock.callCount(), 2, 'a second read inside the TTL is a cache hit')
  forgetDiscordIdentity('test-dedupe-token')
  await readDiscordIdentity('test-dedupe-token')
  assert.equal(fetchStub.mock.callCount(), 4, 'forget forces a fresh lookup')
})

test('a 429 carries Retry-After and maps to a 429 response with the same wait', async t => {
  discordStub(t, () => new Response('{"message":"You are being rate limited."}', { status: 429, headers: { 'Retry-After': '12' } }))
  const error = await readDiscordIdentity('test-limited-token').then(() => null, (failure: unknown) => failure)
  assert.ok(error instanceof DiscordRequestError)
  assert.equal(error.status, 429)
  assert.equal(error.retryAfter, 12)
  assert.deepEqual(discordFailure(error), { kind: 'rate-limited', retryAfter: 12 })
  const response = discordFailureResponse(error)
  assert.equal(response?.status, 429)
  assert.equal(response?.headers.get('retry-after'), '12')
  assert.equal((await response?.json()).retryAfter, 12)
})

test('timeouts and Discord outages are reported as unavailable, 401 as an expired session', async t => {
  discordStub(t, () => { throw new DOMException('The operation timed out.', 'TimeoutError') })
  const timeout = await readDiscordIdentity('test-timeout-token').then(() => null, (failure: unknown) => failure)
  assert.ok(timeout instanceof DiscordRequestError && timeout.status === 0)
  assert.equal(discordFailure(timeout)?.kind, 'unavailable')
  assert.equal(discordFailureResponse(timeout)?.status, 503)
  assert.equal(discordFailure(new DiscordRequestError(502))?.kind, 'unavailable')
  assert.equal(discordFailure(new DiscordRequestError(401))?.kind, 'session')
  assert.equal(discordFailureResponse(new DiscordRequestError(401)), null)
  assert.equal(discordFailureResponse(new Error('database')), null)
})
