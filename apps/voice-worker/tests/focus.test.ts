import assert from 'node:assert/strict'
import { test } from 'node:test'
import { focusLine } from '../src/activity.js'
import { readQueuedRow } from '../src/music-queue.js'

const row = { id: '1000000000000000003', guild_id: '1000000000000000004', user_id: '1000000000000000005', locale: 'th', position: null }

test('queued /focus start carries minutes in range and a text channel, nothing else', () => {
  assert.deepEqual(readQueuedRow({ ...row, command: 'focus-start', query: '25:5:4:1000000000000000006' })?.command,
    { type: 'focus-start', focus: 25, rest: 5, rounds: 4, textChannelId: '1000000000000000006' })
  assert.equal(readQueuedRow({ ...row, command: 'focus-start', query: '4:5:4:1000000000000000006' }), null)
  assert.equal(readQueuedRow({ ...row, command: 'focus-start', query: '25:31:4:1000000000000000006' }), null)
  assert.equal(readQueuedRow({ ...row, command: 'focus-start', query: '25:5:9:1000000000000000006' }), null)
  assert.equal(readQueuedRow({ ...row, command: 'focus-start', query: null }), null)
  assert.deepEqual(readQueuedRow({ ...row, command: 'focus-stop', query: null })?.command, { type: 'focus-stop' })
})

test('focus announcements say the round, the minutes and the total', () => {
  const plan = { focus: 25, rest: 5, rounds: 4 }
  assert.match(focusLine({ phase: 'focus', round: 2, plan }, 'th'), /รอบที่ 2 จาก 4 รอบ 25 นาที/)
  assert.match(focusLine({ phase: 'break', round: 2, plan }, 'en'), /5 minute break/)
  assert.match(focusLine({ phase: 'done', round: 4, plan, total: 100 }, 'th'), /100 นาที/)
})

test('queued random voice requests carry one of the four modes', () => {
  assert.deepEqual(readQueuedRow({ ...row, command: 'voice-random', query: 'empty' })?.command, { type: 'voice-random', mode: 'empty' })
  assert.equal(readQueuedRow({ ...row, command: 'voice-random', query: 'all' }), null)
  assert.equal(readQueuedRow({ ...row, command: 'voice-random', query: null }), null)
})
