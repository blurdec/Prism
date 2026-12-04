import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseReactionRoleChange, parseReactionRoleEvent, reactionReference } from '../lib/community/reaction-roles'

const guildId = '1400000000000000001'
const channelId = '1400000000000000002'
const messageId = '1400000000000000003'
const roleId = '1400000000000000004'

test('reaction roles only accept messages in the selected server and channel', () => {
  const input = { action: 'add', channelId, message: `https://discord.com/channels/${guildId}/${channelId}/${messageId}`, roleId, reaction: 'U+2705' }
  assert.equal(parseReactionRoleChange(input, guildId)?.action, 'add')
  assert.equal(parseReactionRoleChange(input, roleId), null)
  assert.equal(parseReactionRoleChange({ ...input, channelId: roleId }, guildId), null)
  assert.equal(parseReactionRoleChange({ ...input, message: input.message.replace('discord.com', 'example.test') }, guildId), null)
  assert.equal(parseReactionRoleChange({ ...input, roleId: guildId }, guildId), null)
})

test('reaction role references are canonical and rejects text and multiple reactions', () => {
  assert.deepEqual(reactionReference('U+2764 U+FE0F'), { key: 'unicode:2764', api: '\u2764\uFE0F' })
  assert.deepEqual(reactionReference(`<a:test_role:${roleId}>`), { key: `custom:${roleId}`, api: `test_role:${roleId}` })
  for (const value of ['test', 'U+FFFD', 'U+110000', 'U+2705 U+2705', 'test/../../../']) assert.equal(reactionReference(value), null)
})

test('reaction role event requires exact IDs and a supported action', () => {
  const event = { guildId, channelId, messageId, userId: roleId, action: 'remove', emoji: { id: null, name: '\u2764' } }
  assert.equal(parseReactionRoleEvent(event)?.key, 'unicode:2764')
  assert.equal(parseReactionRoleEvent({ ...event, action: 'all' }), null)
  assert.equal(parseReactionRoleEvent({ ...event, channelId: '/' }), null)
})
