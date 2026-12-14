import assert from 'node:assert/strict'
import test from 'node:test'
import { parseShardSnapshot, shardForServer } from '../lib/status/shards'

test('looks up shards without rounding large Discord IDs to a JavaScript number', () => {
  assert.equal(shardForServer('1000000000001835007', 17), 1)
  assert.equal(shardForServer(' 18446744073709551615 ', 17), 3)
  assert.equal(shardForServer('18446744073709551616', 17), null)
  assert.equal(shardForServer('1000000000000065535', 0), null)
  assert.equal(shardForServer('123.456', 3), null)
})

test('validates shard reports and strips fields outside the public status schema', () => {
  const first = { id: 0, connected: false, latencyMs: null, servers: 0 }
  const second = { id: 1, connected: true, latencyMs: 42, servers: 7 }
  assert.deepEqual(parseShardSnapshot({ shardCount: 2, shards: [{ ...second, guildIds: ['private'] }, first] }),
    { shardCount: 2, shards: [first, second] })
  assert.equal(parseShardSnapshot({ shardCount: 2, shards: [first, first] }), null)
  assert.equal(parseShardSnapshot({ shardCount: 1, shards: [second] }), null)
  assert.equal(parseShardSnapshot({ shardCount: 1, shards: [{ ...first, latencyMs: 50 }] }), null)
})

test('accepts the Music Worker Lavalink state and rejects anything else', () => {
  const shard = { id: 0, connected: true, latencyMs: 40, servers: 1 }
  assert.deepEqual(parseShardSnapshot({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', host: 'private' } }),
    { shardCount: 1, shards: [shard], music: { lavalink: 'ready' } })
  assert.equal(parseShardSnapshot({ shardCount: 1, shards: [shard], music: { lavalink: 'up' } }), null)
  assert.equal(parseShardSnapshot({ shardCount: 1, shards: [shard], music: null }), null)
})

const musicOf = (value: unknown) => { const parsed = parseShardSnapshot(value); return parsed && 'music' in parsed ? parsed.music : undefined }

test('keeps Music Worker source health when well formed and drops it otherwise', () => {
  const shard = { id: 0, connected: true, latencyMs: 10, servers: 2 }
  const youtube = { search: 'failing', plays: 1, failures: 4 }
  const soundcloud = { search: 'ok', plays: 3, failures: 0 }
  assert.deepEqual(musicOf({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', sources: { youtube, soundcloud } } }),
    { lavalink: 'ready', sources: { youtube, soundcloud } })
  // Older workers and malformed sources still parse, without sources.
  assert.deepEqual(musicOf({ shardCount: 1, shards: [shard], music: { lavalink: 'ready' } }), { lavalink: 'ready' })
  assert.deepEqual(musicOf({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', sources: { youtube: { search: 'maybe' } } } }), { lavalink: 'ready' })
})

test('the worker reports which TTS voice it uses; bad values are dropped', () => {
  const shard = { id: 0, connected: true, latencyMs: 40, servers: 1 }
  assert.deepEqual(musicOf({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', tts: { voice: 'cloud', cloud: 4, fallback: 1 } } }),
    { lavalink: 'ready', tts: { voice: 'cloud', cloud: 4, fallback: 1 } })
  assert.deepEqual(musicOf({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', tts: { voice: 'robot', cloud: 1, fallback: 0 } } }), { lavalink: 'ready' })
})

test('the Music Worker reports whether it can read music requests; only a safe error code is kept', () => {
  const shard = { id: 0, connected: true, latencyMs: 40, servers: 2 }
  const queueOf = (queue: unknown) => { const parsed = parseShardSnapshot({ shardCount: 1, shards: [shard], music: { lavalink: 'ready', queue } }); return parsed && 'music' in parsed ? parsed.music?.queue : undefined }
  assert.deepEqual(queueOf({ state: 'ok' }), { state: 'ok' })
  assert.deepEqual(queueOf({ state: 'failing', code: '28P01' }), { state: 'failing', code: '28P01' })
  assert.deepEqual(queueOf({ state: 'failing', code: 'postgres://u:secret@h/db' }), { state: 'failing' })
  assert.equal(queueOf({ state: 'broken' }), undefined, 'a malformed queue report is dropped, not the whole report')
  assert.equal(queueOf(undefined), undefined, 'older workers send none')
})
