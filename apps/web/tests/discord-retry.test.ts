import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createReadCache, withDiscordRetry } from '../lib/discord/read-cache'
import { retryGet } from '../lib/dashboard/retry-get'

const noSleep = async () => {}
const reply = (status: number, headers: Record<string, string> = {}) => new Response(status === 204 ? null : '{}', { status, headers })

function sequence(...steps: Array<number | Error>) {
  let calls = 0
  const request = async () => {
    const step = steps[Math.min(calls++, steps.length - 1)]!
    if (step instanceof Error) throw step
    return reply(step, step === 429 ? { 'retry-after': '1' } : {})
  }
  return { request, calls: () => calls }
}

test('withDiscordRetry retries a short 429, a 5xx and a network error once', async () => {
  for (const first of [429, 503, new Error('timeout')]) {
    const s = sequence(first, 200)
    assert.equal((await withDiscordRetry(s.request, { sleep: noSleep })).status, 200)
    assert.equal(s.calls(), 2)
  }
})

test('withDiscordRetry hands back a long 429 and does not retry 4xx', async () => {
  let calls = 0
  const long = await withDiscordRetry(async () => { calls++; return reply(429, { 'retry-after': '30' }) }, { sleep: noSleep })
  assert.equal(long.status, 429)
  assert.equal(calls, 1)
  const s = sequence(403, 200)
  assert.equal((await withDiscordRetry(s.request, { sleep: noSleep })).status, 403)
  assert.equal(s.calls(), 1)
})

test('read cache shares one request, expires, and never caches failures', async () => {
  let clock = 0
  let loads = 0
  const cache = createReadCache<{ n: number }>({ ttlMs: 10, now: () => clock })
  const load = async () => ({ n: ++loads })
  const [a, b] = await Promise.all([cache.read('k', load), cache.read('k', load)])
  assert.deepEqual([a, b, loads], [{ n: 1 }, { n: 1 }, 1])
  a.n = 99
  assert.deepEqual(await cache.read('k', load), { n: 1 })
  clock = 11
  assert.deepEqual(await cache.read('k', load), { n: 2 })
  await assert.rejects(cache.read('bad', async () => { throw new Error('no') }))
  assert.deepEqual(await cache.read('bad', load), { n: 3 })
})

test('read cache with ttl 0 always loads', async () => {
  let loads = 0
  const cache = createReadCache<number>({ ttlMs: 0 })
  await cache.read('k', async () => ++loads)
  await cache.read('k', async () => ++loads)
  assert.equal(loads, 2)
})

test('retryGet retries 502/503/429 and network errors up to three tries', async () => {
  const s = sequence(502, new Error('offline'), 200)
  const response = await retryGet('/x', {}, { sleep: noSleep, fetcher: s.request as typeof fetch })
  assert.equal(response.status, 200)
  assert.equal(s.calls(), 3)
  const stuck = sequence(503)
  assert.equal((await retryGet('/x', {}, { sleep: noSleep, fetcher: stuck.request as typeof fetch })).status, 503)
  assert.equal(stuck.calls(), 3)
})

test('retryGet leaves other errors, long rate limits and writes alone', async () => {
  const s = sequence(404, 200)
  assert.equal((await retryGet('/x', {}, { sleep: noSleep, fetcher: s.request as typeof fetch })).status, 404)
  assert.equal(s.calls(), 1)
  let calls = 0
  const long = await retryGet('/x', {}, { sleep: noSleep, fetcher: (async () => { calls++; return reply(429, { 'retry-after': '60' }) }) as typeof fetch })
  assert.equal(long.status, 429)
  assert.equal(calls, 1)
  await assert.rejects(retryGet('/x', { method: 'POST' }))
})
