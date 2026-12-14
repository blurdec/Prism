import assert from 'node:assert/strict'
import { test } from 'node:test'
import { lavalinkFromWorker, publicShardReport } from '../lib/status/shards'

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

test('an online worker that cannot read music requests shows Music as down', () => {
  const failing = { ...report('live', 'ready'), music: { ...report('live', 'ready').music, queue: { state: 'failing' as const, code: '28P01' } } }
  assert.equal(lavalinkFromWorker(unconfigured, failing).state, 'down')
  assert.equal(lavalinkFromWorker(unconfigured, failing).reason, 'worker-queue')
  const ok = { ...failing, music: { ...failing.music, queue: { state: 'ok' as const } } }
  assert.equal(lavalinkFromWorker(unconfigured, ok).state, 'up')
})

test('the public status keeps the queue state but not its error code or the member total', () => {
  const live = { ...report('live', 'ready'), reach: 1234, music: { ...report('live', 'ready').music, queue: { state: 'failing' as const, code: '28P01' } } }
  const shown = publicShardReport(live)
  assert.ok(shown.mode === 'live' && !('reach' in shown))
  assert.deepEqual(shown.mode === 'live' ? shown.music?.queue : null, { state: 'failing' })
  assert.equal(live.music.queue.code, '28P01', 'the stored report is not changed')
  assert.deepEqual(publicShardReport({ mode: 'waiting' }), { mode: 'waiting' })
})
