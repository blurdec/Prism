import assert from 'node:assert/strict'
import { test } from 'node:test'
import { reactionRoleDispatch } from '../src/reaction-roles.js'

const details = {
  guild_id: '1400000000000000001',
  channel_id: '1400000000000000002',
  message_id: '1400000000000000003',
  user_id: '1400000000000000004',
  emoji: { id: null, name: '\u2705' },
}

test('raw reaction dispatch works for uncached guild messages and maps the action', () => {
  const added = reactionRoleDispatch({ t: 'MESSAGE_REACTION_ADD', d: details }, undefined)
  assert.equal(added?.guildId, details.guild_id)
  assert.equal(added?.changes.action, 'add')
  assert.equal(reactionRoleDispatch({ t: 'MESSAGE_REACTION_REMOVE', d: details }, undefined)?.changes.action, 'remove')
})

test('raw dispatch ignores DMs, bots, burst reactions, and bulk removals', () => {
  for (const d of [
    { ...details, guild_id: undefined },
    { ...details, member: { user: { bot: true } } },
    { ...details, burst: true },
    { ...details, type: 1 },
  ]) assert.equal(reactionRoleDispatch({ t: 'MESSAGE_REACTION_ADD', d }, undefined), null)
  assert.equal(reactionRoleDispatch({ t: 'MESSAGE_REACTION_ADD', d: details }, details.user_id), null)
  assert.equal(reactionRoleDispatch({ t: 'MESSAGE_REACTION_REMOVE_ALL', d: details }, undefined), null)
})
