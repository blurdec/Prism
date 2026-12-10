import assert from 'node:assert/strict'
import { test } from 'node:test'
import { permissionBits as p } from '../lib/discord/permissions'
import { caseTypeFor, parseCaseFilters } from '../lib/safety/cases'
import { moderationCommands, parseModCommand } from '../lib/safety/mod-commands'

const member = '1100000000000000005'

test('case view and list register as moderator-only subcommands', () => {
  const command = moderationCommands.find(item => item.name === 'case')
  assert.equal(command?.default_member_permissions, String(p.MODERATE_MEMBERS))
  assert.deepEqual(command?.options?.map(option => [option.type, option.name]), [[1, 'view'], [1, 'list']])
  assert.equal(command?.options?.[0]?.options?.[0]?.type, 3, 'case IDs must not pass through a JS number')
})

test('case IDs are positive signed 64-bit integers, with no overflow or duplicate filters', () => {
  assert.equal(parseCaseFilters(new URLSearchParams('id=9223372036854775807'))?.id, '9223372036854775807')
  for (const query of ['id=0', 'id=012', 'id=1.2', 'id=9223372036854775808', 'id=1&id=2']) {
    assert.equal(parseCaseFilters(new URLSearchParams(query)), null, query)
  }
  assert.equal(parseCaseFilters(new URLSearchParams('type=unban'))?.type, 'unban')
})

test('untimeout shares the timeout action and unban accepts a banned user ID', () => {
  assert.deepEqual(parseModCommand('untimeout', { member, reason: ' Dispute resolved ' }), {
    action: 'timeout', userId: member, minutes: 0, reason: 'Dispute resolved',
  })
  assert.deepEqual(parseModCommand('unban', { user: member, reason: 'Appeal granted' }), {
    action: 'unban', userId: member, minutes: 0, reason: 'Appeal granted',
  })
  assert.equal(parseModCommand('unban', { user: 'not an ID', reason: 'Appeal granted' }), null)
  assert.equal(caseTypeFor('timeout', 0), 'timeout_removed')
  assert.equal(moderationCommands.find(item => item.name === 'unban')?.default_member_permissions, String(p.BAN_MEMBERS))
})
