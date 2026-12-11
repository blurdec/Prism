import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lavalinkFromWorker } from '../lib/status/shards'

const unconfigured = { state: 'unconfigured' as const, latencyMs: null }
const report = (mode: 'live' | 'stale', lavalink: 'ready' | 'connecting', soundcloud: 'ok' | 'failing' = 'ok') => ({
  mode, checkedAt: '2026-12-11T00:00:00.000Z', shardCount: 1, shards: [],
  music: { lavalink, sources: { youtube: { search: 'ok' as const, plays: 0, failures: 0 }, soundcloud: { search: soundcloud, plays: 0, failures: 0 } } },
})

test('a direct Lavalink check wins; otherwise the status uses the Music Worker report', () => {
  assert.deepEqual(lavalinkFromWorker({ state: 'up', latencyMs: 40 }, report('live', 'connecting')), { state: 'up', latencyMs: 40, source: 'direct' })
  assert.equal(lavalinkFromWorker(unconfigured, report('live', 'ready')).state, 'up')
  assert.deepEqual(lavalinkFromWorker(unconfigured, report('live', 'ready', 'failing')), { state: 'degraded', latencyMs: null, source: 'worker', sources: { youtube: 'ok', soundcloud: 'failing' } })
  assert.equal(lavalinkFromWorker(unconfigured, report('live', 'connecting')).reason, 'worker-connecting')
  assert.equal(lavalinkFromWorker(unconfigured, report('stale', 'ready')).reason, 'worker-offline')
  assert.deepEqual(lavalinkFromWorker(unconfigured, { mode: 'waiting' }), unconfigured)
})
