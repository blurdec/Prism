import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createSourceHealth } from '../src/source-health.js'

test('source health probes search and counts plays and failures over the last hour', async () => {
  let now = 0
  const health = createSourceHealth(() => now)
  assert.deepEqual(health.report().youtube, { search: 'unknown', plays: 0, failures: 0 })
  const node = { connected: true, rest: { loadTracks: async (id: string) => id.startsWith('yt') ? { loadType: 'error', data: {} } : { loadType: 'search', data: [{}] } } }
  await health.probe(node as never)
  health.record('youtube', false)
  health.record('youtube', true)
  health.record('http', false)
  assert.deepEqual(health.report(), { youtube: { search: 'failing', plays: 1, failures: 1 }, soundcloud: { search: 'ok', plays: 0, failures: 0 } })
  now += 61 * 60_000
  assert.deepEqual(health.report().youtube, { search: 'failing', plays: 0, failures: 0 })
  await health.probe({ connected: false } as never)
  assert.equal(health.report().youtube.search, 'failing')
})

test('channels Discord hides from the bot are recognised', async () => {
  const { isHiddenFromBot } = await import('../src/source-health.js')
  assert.equal(isHiddenFromBot({ name: '___hidden___' }), true)
  assert.equal(isHiddenFromBot({ name: 'Lounge', flags: { bitfield: 1 << 17 } }), true)
  assert.equal(isHiddenFromBot({ name: 'Lounge', flags: 0 }), false)
})
