import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modFailureText, modSuccessText, moderationCommands, parseModCommand } from '../lib/safety/mod-commands'
import { commandShape } from '../lib/community/tools'
import { readCommunity, parseCommunityChange, reservedCommandNames } from '../lib/community/settings'
import { permissionBits as p } from '../lib/discord/permissions'
import { resourceAuditEntry } from '../lib/dashboard/resource-audit'

const member = '1100000000000000005'

test('moderation commands are hidden from members without the matching Discord permission', () => {
  const byName = Object.fromEntries(moderationCommands.map(command => [command.name, command.default_member_permissions]))
  assert.deepEqual(byName, { timeout: String(p.MODERATE_MEMBERS), kick: String(p.KICK_MEMBERS), ban: String(p.BAN_MEMBERS) })
  for (const name of ['timeout', 'kick', 'ban']) assert.ok(reservedCommandNames.includes(name), name + ' cannot be taken by a custom command')
})

test('the module defaults to off and accepts only { enabled }', () => {
  assert.equal(readCommunity({}).modCommands.enabled, false)
  assert.deepEqual(parseCommunityChange({ module: 'modCommands', settings: { enabled: true } }), { module: 'modCommands', settings: { enabled: true } })
  assert.equal(parseCommunityChange({ module: 'modCommands', settings: { enabled: 'yes' } }), null)
  assert.equal(parseCommunityChange({ module: 'modCommands', settings: { enabled: true, extra: 1 } }), null)
})

test('a permission change on a registered command is detected as a difference, so sync updates it', () => {
  const command = moderationCommands[1]!
  const withPermission = commandShape(command)
  assert.notEqual(withPermission, commandShape({ ...command, default_member_permissions: undefined }))
  assert.equal(commandShape({ description: 'x', options: [], default_member_permissions: null }), commandShape({ description: 'x', options: [] }),
    'commands Discord returns without permissions keep their old shape, so existing commands are not rewritten')
})

test('command options are validated before anything reaches Discord', () => {
  assert.deepEqual(parseModCommand('kick', { member, reason: ' spam ' }), { action: 'kick', userId: member, minutes: 0, reason: 'spam' })
  assert.deepEqual(parseModCommand('timeout', { member, minutes: 10, reason: 'flood' }), { action: 'timeout', userId: member, minutes: 10, reason: 'flood' })
  assert.equal(parseModCommand('timeout', { member, minutes: 40_321, reason: 'x' }), null)
  assert.equal(parseModCommand('timeout', { member, minutes: 1.5, reason: 'x' }), null)
  assert.equal(parseModCommand('timeout', { member, reason: 'x' }), null)
  assert.equal(parseModCommand('ban', { member: 'everyone', reason: 'x' }), null)
  assert.equal(parseModCommand('ban', { member, reason: '' }), null)
  assert.equal(parseModCommand('ban', { member, reason: 'x'.repeat(301) }), null)
  assert.equal(parseModCommand('purge', { member, reason: 'x' }), null)
})

test('replies are Thai or English and explain refusals', () => {
  assert.match(modSuccessText({ action: 'timeout', userId: member, minutes: 0, reason: 'x' }, false), /Removed the timeout/)
  assert.match(modSuccessText({ action: 'ban', userId: member, minutes: 0, reason: 'x' }, true), /^แบน <@1100000000000000005> แล้ว/)
  const hierarchy = 'Choose another member below both your highest role and Prism’s highest role.'
  assert.match(modFailureText(hierarchy, true), /ยศต่ำกว่า/)
  assert.equal(modFailureText(hierarchy, false), hierarchy)
  assert.equal(modFailureText('Unknown', true), 'Unknown')
})

test('role and channel changes produce Activity log entries without member content', () => {
  assert.deepEqual(resourceAuditEntry({ kind: 'channel-lock', id: '1100000000000000009', locked: true }), { eventType: 'channel.locked', details: { channelId: '1100000000000000009' } })
  assert.deepEqual(resourceAuditEntry({ kind: 'role-member', id: '1100000000000000008', userId: member, grant: false }),
    { eventType: 'role.removed', details: { roleId: '1100000000000000008', targetId: member } })
  assert.equal(resourceAuditEntry({ kind: 'role-delete', id: '1100000000000000008', confirm: 'Mods' }).eventType, 'role.deleted')
})
