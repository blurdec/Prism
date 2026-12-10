import assert from 'node:assert/strict'
import { test } from 'node:test'
import { modFailureText, modSuccessText, moderationCommands, parseModCommand, parseWarnCommand, warnReplyText, warningsText } from '../lib/safety/mod-commands'
import { defaultSafety, parseSafetyChange, readSafety } from '../lib/safety/settings'
import { commandShape } from '../lib/community/tools'
import { readCommunity, parseCommunityChange, reservedCommandNames } from '../lib/community/settings'
import { permissionBits as p } from '../lib/discord/permissions'
import { resourceAuditEntry } from '../lib/dashboard/resource-audit'

const member = '1100000000000000005'

test('moderation commands are hidden from members without the matching Discord permission', () => {
  const byName = Object.fromEntries(moderationCommands.map(command => [command.name, command.default_member_permissions]))
  assert.deepEqual(byName, { timeout: String(p.MODERATE_MEMBERS), kick: String(p.KICK_MEMBERS), ban: String(p.BAN_MEMBERS),
    warn: String(p.MODERATE_MEMBERS), warnings: String(p.MODERATE_MEMBERS), purge: String(p.MANAGE_MESSAGES),
    untimeout: String(p.MODERATE_MEMBERS), unban: String(p.BAN_MEMBERS), case: String(p.MODERATE_MEMBERS) })
  for (const name of ['timeout', 'kick', 'ban', 'warn', 'warnings', 'purge', 'untimeout', 'unban', 'case']) assert.ok(reservedCommandNames.includes(name), name + ' cannot be taken by a custom command')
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

test('/warn and /warnings options are validated, and the DM defaults to on', () => {
  assert.deepEqual(parseWarnCommand('warn', { member, reason: ' spam ' }), { kind: 'warn', userId: member, reason: 'spam', notify: true })
  assert.deepEqual(parseWarnCommand('warn', { member, reason: 'spam', dm: false }), { kind: 'warn', userId: member, reason: 'spam', notify: false })
  assert.equal(parseWarnCommand('warn', { member, reason: '' }), null)
  assert.equal(parseWarnCommand('warn', { member, reason: 'x'.repeat(301) }), null)
  assert.equal(parseWarnCommand('warn', { member: 'everyone', reason: 'x' }), null)
  assert.deepEqual(parseWarnCommand('warnings', { member }), { kind: 'warnings', userId: member })
  assert.equal(parseWarnCommand('kick', { member, reason: 'x' }), null)
})

test('automatic punishment settings default to off and reject out-of-range values', () => {
  assert.deepEqual(readSafety({}).warnEscalation, defaultSafety().warnEscalation)
  assert.equal(defaultSafety().warnEscalation.enabled, false)
  const ok = { enabled: true, warnings: 3, windowDays: 30, action: 'kick', timeoutMinutes: 60 }
  assert.deepEqual(parseSafetyChange({ module: 'warnEscalation', settings: ok }), { module: 'warnEscalation', settings: ok })
  for (const bad of [{ ...ok, warnings: 1 }, { ...ok, warnings: 11 }, { ...ok, windowDays: 0 }, { ...ok, action: 'mute' }, { ...ok, timeoutMinutes: 40_321 }, { ...ok, extra: 1 }])
    assert.equal(parseSafetyChange({ module: 'warnEscalation', settings: bad }), null, JSON.stringify(bad))
  assert.deepEqual(readSafety({ warnEscalation: { ...ok, action: 'mute' } }).warnEscalation, defaultSafety().warnEscalation, 'a broken stored rule falls back to off')
})

test('/warn replies say what automatic punishment did, in Thai and English', () => {
  assert.equal(warnReplyText(member, true, null, false), `Warned <@${member}>. The case was recorded.`)
  assert.match(warnReplyText(member, false, null, true), /ส่ง DM ไม่สำเร็จ/)
  const applied = { action: 'timeout' as const, minutes: 60, warnings: 3, applied: true, problem: null }
  assert.match(warnReplyText(member, true, applied, false), /3 warnings reached, so Prism applied a 60-minute timeout\./)
  assert.match(warnReplyText(member, true, applied, true), /ครบ 3 คำเตือน ลงโทษอัตโนมัติ: จำกัดสิทธิ์ 60 นาที/)
  const refused = { action: 'ban' as const, minutes: 0, warnings: 3, applied: false,
    problem: 'Your account and Prism both need the relevant moderation permission.' }
  assert.match(warnReplyText(member, true, refused, false), /could not apply a ban: Your account and Prism/)
  assert.match(warnReplyText(member, true, refused, true), /ทั้งคุณและ Prism ต้องมีสิทธิ์/)
})

test('/warnings lists recent warnings with Discord timestamps', () => {
  assert.equal(warningsText(member, { warnings: [], total: 0, recent: 0 }, null, false), `<@${member}> has no warnings.`)
  const text = warningsText(member, { warnings: [{ id: '7', reason: 'Spam', createdAt: '2026-12-01T00:00:00Z' }], total: 1, recent: 1 }, 30, false)
  assert.equal(text, `<@${member}> has 1 warning (1 in the last 30 days).\n#7 · <t:1796083200:d> · Spam`)
})
