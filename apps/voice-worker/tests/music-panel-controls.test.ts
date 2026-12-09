import assert from 'node:assert/strict'
import { test } from 'node:test'
import { musicIcons, playbackRows } from '../src/music-panel-controls.js'
import { readQueuedRow } from '../src/music-queue.js'
import { MusicQueue } from '../src/queue.js'

const id = '00000000-0000-4000-8000-000000000001'
const channelId = '1000000000000000001'
const messageId = '1000000000000000002'

test('transport fits the five-button Discord limit and volume sits on its own row', () => {
  const ids = musicIcons(`stop=${channelId},pause=broken`)
  const [transport, volume] = playbackRows({ id, paused: false, previous: false, waiting: 1, volume: 100 }, ids).map(row => row.toJSON())
  assert.equal(transport?.components.length, 5)
  assert.equal(volume?.components.length, 3)
  assert.ok(volume?.components.some(button => 'custom_id' in button && button.custom_id === `prism:music:loop:${id}`))
  assert.ok(transport?.components.some(button => 'emoji' in button && button.emoji?.id === channelId))
  assert.ok(transport?.components.some(button => 'label' in button && button.label === 'Previous' && button.disabled))
  assert.ok(volume?.components.some(button => 'label' in button && button.label === 'Volume +10' && button.disabled))
  const paused = playbackRows({ id, paused: true, previous: true, waiting: 2, volume: 0 })
  const resume = paused[0]?.components[2]?.toJSON()
  assert.ok(resume && 'label' in resume)
  assert.equal(resume.label, 'Resume')
})

test('panel volume requests carry the track, channel and message and reject unscoped writes', () => {
  const row = { id: channelId, guild_id: channelId, user_id: channelId, locale: 'en', command: 'volume', position: 0, query: `${id}:${channelId}:${messageId}` }
  assert.deepEqual(readQueuedRow(row)?.panel, { requestId: id, channelId, messageId })
  assert.deepEqual(readQueuedRow(row)?.command, { type: 'volume', value: 0 })
  assert.equal(readQueuedRow({ ...row, position: 101 }), null)
  assert.deepEqual(readQueuedRow({ ...row, query: null })?.command, { type: 'volume', value: 0, exact: true }, 'without a panel it is /volume')
  assert.equal(readQueuedRow({ ...row, query: 'not-a-panel' }), null)
})

test('previous restores the last track without dropping the current one or reusing stale button IDs', () => {
  const queue = new MusicQueue()
  const make = (name: string) => ({ track: { title: name, encoded: 'fixture' }, requestedBy: channelId, id: name })
  queue.add(make('First'))
  queue.add(make('Second'))
  queue.add(make('Third'))
  assert.equal(queue.next()?.id, 'First')
  assert.equal(queue.previous(), null)
  assert.equal(queue.next()?.id, 'Second')
  const restored = queue.previous()
  assert.equal(restored?.track.title, 'First')
  assert.notEqual(restored?.id, 'First')
  assert.deepEqual(queue.waiting.map(item => item.track.title), ['Second', 'Third'])
  assert.notEqual(queue.next()?.id, 'Second')
})

test('loop repeats the song, then the queue; skip moves on and a loop request needs the panel', () => {
  const queue = new MusicQueue()
  const make = (name: string) => ({ track: { title: name, encoded: 'fixture' }, requestedBy: channelId, id: name })
  queue.add(make('First'))
  queue.add(make('Second'))
  queue.next()
  assert.equal(queue.cycleLoop(), 'track')
  const again = queue.next()
  assert.equal(again?.track.title, 'First')
  assert.notEqual(again?.id, 'First', 'a repeat gets a new request id so its end event is told apart')
  assert.equal(queue.next(true)?.track.title, 'Second')
  assert.equal(queue.cycleLoop(), 'queue')
  assert.equal(queue.next()?.track.title, 'Second', 'the queue was empty, so the finished song comes back')
  assert.equal(queue.cycleLoop(), 'off')
  assert.equal(queue.next(), null)
  const row = { id: channelId, guild_id: channelId, user_id: channelId, locale: 'en', command: 'loop', position: null, query: `${id}:${channelId}:${messageId}` }
  assert.deepEqual(readQueuedRow(row)?.command, { type: 'loop' })
  assert.equal(readQueuedRow({ ...row, query: null }), null)
})
