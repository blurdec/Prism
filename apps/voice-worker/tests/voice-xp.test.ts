import assert from 'node:assert/strict'
import test from 'node:test'
import { VoiceMinutes } from '../src/voice-xp.js'

const guild = '123456789012345678'
const room = '223456789012345678'
const peers = ['323456789012345678', '423456789012345678'].map(userId => ({ userId, roles: [] }))

test('voice credits only a completed UTC minute and does not emit its replay', () => {
  const tracker = new VoiceMinutes()
  tracker.observe(guild, room, null, peers, 120_000)
  assert.equal(tracker.collect(179_999)?.groups.size, 0)
  assert.deepEqual(tracker.collect(180_000)?.groups.get(guild), peers.map(peer => ({ ...peer, channelId: room, parentId: null })))
  assert.equal(tracker.collect(180_001), null)
})

test('a member going solo resets eligibility for the room', () => {
  const tracker = new VoiceMinutes()
  tracker.observe(guild, room, null, peers, 120_000)
  tracker.observe(guild, room, null, peers.slice(0, 1), 170_000)
  tracker.observe(guild, room, null, peers, 175_000)
  assert.equal(tracker.collect(180_000)?.groups.size, 0)
  assert.equal(tracker.collect(240_000)?.groups.get(guild)?.length, 2)
})

test('rooms removed from snapshots and gateway resets cannot earn missed voice time', () => {
  const tracker = new VoiceMinutes()
  tracker.observe(guild, room, null, peers, 120_000)
  tracker.retainChannels(new Set())
  assert.equal(tracker.collect(180_000)?.groups.size, 0)
  tracker.observe(guild, room, null, peers, 180_000)
  tracker.clear()
  assert.equal(tracker.collect(240_000)?.groups.size, 0)
})
