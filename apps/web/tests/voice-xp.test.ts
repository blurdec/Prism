import assert from 'node:assert/strict'
import test from 'node:test'
import { defaultCommunity, parseCommunityChange, readCommunity, type LevelSettings } from '../lib/community/settings'
import { parseVoiceAttendance } from '../lib/community/voice'

const channelId = '123456789012345678'
const userId = '223456789012345678'
const role = '323456789012345678'
const member = { channelId, parentId: null, userId, roles: [role] }

test('voice payload accepts recent completed minutes, rejects duplicate members and bad role lists', () => {
  assert.deepEqual(parseVoiceAttendance({ minute: 4, attendees: [member] }, 300_000), { minute: 4, attendees: [member] })
  assert.equal(parseVoiceAttendance({ minute: 5, attendees: [member] }, 300_000), null)
  assert.equal(parseVoiceAttendance({ minute: 1, attendees: [member] }, 300_000), null)
  assert.equal(parseVoiceAttendance({ minute: 4, attendees: [member, member] }, 300_000), null)
  assert.equal(parseVoiceAttendance({ minute: 4, attendees: [{ ...member, roles: ['not a role'] }] }, 300_000), null)
})

test('existing Light settings survive with voice off until explicitly configured', () => {
  const oldLevels: Partial<LevelSettings> = { ...defaultCommunity().levels }
  delete oldLevels.voiceEnabled
  delete oldLevels.voiceXpPerMinute
  delete oldLevels.card
  const levels = readCommunity({ levels: { ...oldLevels, enabled: true, minXp: 7, maxXp: 9 } }).levels
  assert.equal(levels.enabled, true)
  assert.equal(levels.minXp, 7)
  assert.equal(levels.voiceEnabled, false)
  assert.equal(levels.voiceXpPerMinute, 5)
  assert.deepEqual(levels.card, defaultCommunity().levels.card, 'saved settings get the default level-up card')
  assert.equal(parseCommunityChange({ module: 'levels', settings: { ...levels, voiceEnabled: true, voiceXpPerMinute: 31 } }), null)
  const valid = parseCommunityChange({ module: 'levels', settings: { ...levels, voiceEnabled: true, voiceXpPerMinute: 30 } })
  assert.equal(valid?.module === 'levels' && valid.settings.voiceEnabled, true)
})
