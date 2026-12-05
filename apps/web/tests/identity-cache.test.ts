import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createIdentityCache, identityKey, retryAfterSeconds } from '../lib/dashboard/identity-cache'

class Failure extends Error { constructor(readonly status: number) { super('failed') } }
const staleable = (error: unknown) => error instanceof Failure && (error.status === 0 || error.status === 429 || error.status >= 500)
const invalidates = (error: unknown) => error instanceof Failure && error.status === 401

function harness(results: Array<string | Failure>) {
  let clock = 1_000_000
  let calls = 0
  const cache = createIdentityCache(async (token: string) => {
    const next = results[calls++]
    if (next instanceof Failure) throw next
    return `${next}:${token.length}`
  }, { freshMs: 60_000, staleMs: 15 * 60_000, maxEntries: 3, now: () => clock, canServeStale: staleable, invalidates })
  return { cache, advance: (ms: number) => { clock += ms }, calls: () => calls }
}

test('a fresh entry is a cache hit; an expired one is fetched again', async () => {
  const { cache, advance, calls } = harness(['first', 'second'])
  assert.equal(await cache.read('token-a'), 'first:7')
  advance(59_000)
  assert.equal(await cache.read('token-a'), 'first:7')
  assert.equal(calls(), 1)
  advance(2_000)
  assert.equal(await cache.read('token-a'), 'second:7')
  assert.equal(calls(), 2)
})

test('concurrent reads for one viewer share a single Discord call', async () => {
  let release!: (value: string) => void
  let calls = 0
  const cache = createIdentityCache(() => { calls++; return new Promise<string>(resolve => { release = resolve }) })
  const reads = [cache.read('same'), cache.read('same'), cache.read('same')]
  release('identity')
  assert.deepEqual(await Promise.all(reads), ['identity', 'identity', 'identity'])
  assert.equal(calls, 1)
})

test('rate limits, 5xx and timeouts fall back to a stale copy within the ceiling, then surface the error', async () => {
  const { cache, advance } = harness(['first', new Failure(429), new Failure(503), new Failure(0), new Failure(429)])
  await cache.read('token-a')
  advance(61_000)
  assert.equal(await cache.read('token-a'), 'first:7')
  assert.equal(await cache.read('token-a'), 'first:7')
  assert.equal(await cache.read('token-a'), 'first:7')
  advance(15 * 60_000)
  await assert.rejects(cache.read('token-a'), (error: unknown) => error instanceof Failure && error.status === 429)
})

test('a 401 drops the entry and never serves stale data', async () => {
  const { cache, advance } = harness(['first', new Failure(401), new Failure(503)])
  await cache.read('token-a')
  advance(61_000)
  await assert.rejects(cache.read('token-a'), (error: unknown) => error instanceof Failure && error.status === 401)
  assert.equal(cache.size, 0)
  await assert.rejects(cache.read('token-a'), (error: unknown) => error instanceof Failure && error.status === 503)
})

test('a failure with nothing cached is passed through', async () => {
  const { cache } = harness([new Failure(429)])
  await assert.rejects(cache.read('token-a'), Failure)
})

test('keys are hashes, never the access token, and the cache is bounded', async () => {
  const { cache, advance } = harness(['a', 'b', 'c', 'd'])
  const tokens = ['secret-token-one', 'secret-token-two', 'secret-token-three', 'secret-token-four']
  for (const token of tokens) { await cache.read(token); advance(1_000) }
  assert.equal(cache.size, 3)
  for (const key of cache.keys()) {
    assert.ok(!tokens.some(token => key.includes(token)))
    assert.match(key, /^[\w-]{43}$/)
  }
  assert.ok(!cache.keys().includes(identityKey(tokens[0]!)), 'the oldest entry is evicted first')
})

test('Retry-After accepts seconds, HTTP dates and Discord reset headers', () => {
  const now = Date.parse('2026-12-05T00:00:00Z')
  assert.equal(retryAfterSeconds(new Headers({ 'retry-after': '7' }), now), 7)
  assert.equal(retryAfterSeconds(new Headers({ 'retry-after': '0.4' }), now), 1)
  assert.equal(retryAfterSeconds(new Headers({ 'retry-after': 'Sat, 05 Dec 2026 00:00:30 GMT' }), now), 30)
  assert.equal(retryAfterSeconds(new Headers({ 'x-ratelimit-reset-after': '2.5' }), now), 3)
  assert.equal(retryAfterSeconds(new Headers({ 'retry-after': '99999' }), now), 900)
  assert.equal(retryAfterSeconds(new Headers({ 'retry-after': 'soon' }), now), null)
  assert.equal(retryAfterSeconds(new Headers(), now), null)
})
