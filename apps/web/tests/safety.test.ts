import assert from 'node:assert/strict'
import { test } from 'node:test'
import { parseCaseFilters, parseWarnChange, caseTypeFor } from '../lib/safety/cases'
import { handleJoin, handleSafetyEvent, lockdownActive, type AuditEntry, type SafetyDeps } from '../lib/safety/engine'
import { logMessagePayload, parseSafetyEvent, shouldLog } from '../lib/safety/events'
import { scoreJoin, snowflakeTime } from '../lib/safety/risk'
import { assignableRoleIssues, dangerousRolePermissions, isImmune } from '../lib/safety/roles'
import { defaultSafety, parseSafetyChange, readSafety, safetyProblem, type SafetySettings } from '../lib/safety/settings'
import { roleList } from '../lib/dashboard/role-hierarchy'

const guildId = '1100000000000000002'
const botId = '1100000000000000001'
const owner = '1100000000000000009'
const channel = '1100000000000000010'
const memberRole = '1100000000000000020'
const botRole = '1100000000000000021'
const adminRole = '1100000000000000022'
const highRole = '1100000000000000023'
const defaultAvatar = 'https://cdn.discordapp.com/embed/avatars/1.png'
const customAvatar = 'https://cdn.discordapp.com/avatars/1100000000000000030/abc.webp'

// Snowflake for a given Unix time, so account age is deterministic.
function idAt(ms: number) {
  return String((BigInt(ms) - 1_420_070_400_000n) << 22n)
}

test('safety settings reject unknown keys, out-of-range values, duplicates, and logs without a channel', () => {
  const logs = defaultSafety().serverLogs
  assert.ok(parseSafetyChange({ module: 'serverLogs', settings: logs }))
  assert.equal(parseSafetyChange({ module: 'serverLogs', settings: { ...logs, extra: true } }), null)
  assert.equal(parseSafetyChange({ module: 'serverLogs', settings: { ...logs, events: { ...logs.events, members: true } } }), null)
  assert.equal(parseSafetyChange({ module: 'serverLogs', settings: { ...logs, retentionDays: 91 } }), null)
  assert.equal(parseSafetyChange({ module: 'serverLogs', settings: { ...logs, ignoredRoleIds: [memberRole, memberRole] } }), null)
  assert.equal(parseSafetyChange({ module: 'joinRoles', settings: { ...defaultSafety().joinRoles, enabled: true } }), null, 'enabled with no roles')
  assert.equal(parseSafetyChange({ module: 'joinRoles', settings: { ...defaultSafety().joinRoles, roleIds: Array(6).fill(0).map((_, i) => '11000000000000001' + (10 + i)) } }), null)
  assert.equal(parseSafetyChange({ module: 'raidProtection', settings: { ...defaultSafety().raidProtection, action: 'nuke' } }), null)
  assert.equal(parseSafetyChange({ module: 'raidProtection', settings: { ...defaultSafety().raidProtection, lockdownMinutes: 1_441 } }), null)
  assert.equal(parseSafetyChange({ module: 'other', settings: {} }), null)
  assert.equal(parseSafetyChange(null), null)
})

test('reading stored settings falls back to defaults for empty or damaged data', () => {
  assert.deepEqual(readSafety(null), defaultSafety())
  assert.deepEqual(readSafety({}), defaultSafety())
  const stored = readSafety({ joinRoles: { enabled: 'yes' }, immunityRoles: { roleIds: [memberRole] } })
  assert.deepEqual(stored.joinRoles, defaultSafety().joinRoles)
  assert.deepEqual(stored.immunityRoles.roleIds, [memberRole])
})

test('risk scoring uses account age, default avatar, and join bursts only', () => {
  const now = Date.UTC(2026, 11, 3)
  const settings = { minAccountAgeDays: 7, burstJoins: 10 }
  assert.equal(snowflakeTime(idAt(now - 1_000)), now - 1_000)
  const fresh = scoreJoin({ userId: idAt(now - 3_600_000), avatarUrl: defaultAvatar, recentJoins: 1, now }, settings)
  assert.deepEqual(fresh, { score: 70, factors: ['account-under-1-day', 'default-avatar'], burst: false })
  const established = scoreJoin({ userId: idAt(now - 400 * 86_400_000), avatarUrl: customAvatar, recentJoins: 1, now }, settings)
  assert.equal(established.score, 0)
  const raid = scoreJoin({ userId: idAt(now - 3 * 86_400_000), avatarUrl: defaultAvatar, recentJoins: 12, now }, settings)
  assert.deepEqual(raid, { score: 95, factors: ['account-below-minimum', 'default-avatar', 'join-burst'], burst: true })
  assert.equal(scoreJoin({ userId: idAt(now - 3_600_000), avatarUrl: customAvatar, recentJoins: 0, now }, { ...settings, minAccountAgeDays: 0 }).score, 0)
})

test('relay events are validated and message text is bounded', () => {
  const base = { id: 'delete:1', channelId: channel, messageId: '1100000000000000040', authorId: null, authorRoles: [], bot: false }
  assert.ok(parseSafetyEvent({ kind: 'message-delete', ...base, content: null }))
  assert.equal(parseSafetyEvent({ kind: 'message-delete', ...base, content: 'x'.repeat(1_001) }), null)
  assert.equal(parseSafetyEvent({ kind: 'member-roles', id: 'r:1', userId: owner, added: [], removed: [], roles: [] }), null)
  assert.equal(parseSafetyEvent({ kind: 'channel', id: 'c:1', action: 'rename', channelId: channel, name: 'x', type: 0, parentId: null }), null)
  assert.equal(parseSafetyEvent({ kind: 'autorole', id: 'BAD ID', userId: owner }), null)
  assert.equal(parseSafetyEvent({ kind: 'join', id: 'j:1' }), null, 'join and leave use the existing relay schema')
})

test('server logs honor event toggles, ignore lists, and never log the log channel itself', () => {
  const logs = { ...defaultSafety().serverLogs, channelId: channel, events: { messages: true, members: true, roles: false, channels: true, voice: false }, ignoredChannelIds: ['1100000000000000011'], ignoredRoleIds: [highRole] }
  const message = { kind: 'message-delete' as const, id: 'd:1', channelId: '1100000000000000012', messageId: '1100000000000000040', authorId: owner, authorRoles: [], bot: false, content: 'hi' }
  assert.equal(shouldLog(logs, message), true)
  assert.equal(shouldLog(logs, { ...message, channelId: channel }), false)
  assert.equal(shouldLog(logs, { ...message, channelId: '1100000000000000011' }), false)
  assert.equal(shouldLog(logs, { ...message, authorRoles: [highRole] }), false)
  assert.equal(shouldLog(logs, { kind: 'member-roles', id: 'r', userId: owner, added: [memberRole], removed: [], roles: [memberRole] }), false)
  assert.equal(shouldLog(logs, { kind: 'channel', id: 'c', action: 'create', channelId: '1100000000000000013', name: 'new', type: 0, parentId: '1100000000000000011' }), false)
  assert.equal(shouldLog({ ...logs, channelId: null }, message), false)
})

test('log payloads never ping and escape code fences in forwarded text', () => {
  const payload = logMessagePayload({ kind: 'message-edit', id: 'e', channelId: channel, messageId: '1100000000000000040', authorId: owner,
    authorRoles: [], bot: false, before: '@everyone ```break```', after: null }, 'nonce')
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.enforce_nonce, true)
  const before = payload.embeds[0]!.fields[0]!.value
  assert.equal(before.split('```').length, 3, 'only the wrapping fence remains')
  assert.match(payload.embeds[0]!.fields[1]!.value, /Content unavailable/)
})

const roles = roleList([
  { id: guildId, name: '@everyone', position: 0, managed: false, permissions: '0' },
  { id: memberRole, name: 'Member', position: 1, managed: false, permissions: String(1n << 10n) },
  { id: adminRole, name: 'Mods', position: 2, managed: false, permissions: String(dangerousRolePermissions & (1n << 1n)) },
  { id: botRole, name: 'Prism', position: 3, managed: true, permissions: String(1n << 28n), tags: { bot_id: botId } },
  { id: highRole, name: 'Staff', position: 4, managed: false, permissions: '0' },
])

test('assignable role checks block managed, dangerous, and higher roles for Prism and the viewer', () => {
  const issues = assignableRoleIssues({ roles, roleIds: [memberRole, adminRole, botRole, highRole, guildId, '1100000000000000099'], guildId, botRoles: [botRole] })
  assert.deepEqual(issues.map(item => [item.id, item.issue]), [
    [adminRole, 'dangerous'], [botRole, 'managed'], [highRole, 'above-prism'], [guildId, 'everyone'], ['1100000000000000099', 'missing'],
  ])
  assert.deepEqual(assignableRoleIssues({ roles, roleIds: [memberRole], guildId, botRoles: [botRole], viewer: { roles: [], owner: false } })
    .map(item => item.issue), ['above-you'])
  assert.deepEqual(assignableRoleIssues({ roles, roleIds: [memberRole], guildId, botRoles: [botRole], viewer: { roles: [], owner: true } }), [])
  assert.equal(isImmune([memberRole], [memberRole]), true)
  assert.equal(isImmune([memberRole], []), false)
})

test('case filters and warnings reject malformed input', () => {
  assert.deepEqual(parseCaseFilters(new URLSearchParams('guildId=1')), { type: null, targetId: null, actorId: null, page: 1, pageSize: 20 })
  assert.deepEqual(parseCaseFilters(new URLSearchParams(`type=ban&member=${owner}&page=3`))?.page, 3)
  assert.equal(parseCaseFilters(new URLSearchParams('type=delete')), null)
  assert.equal(parseCaseFilters(new URLSearchParams('page=0')), null)
  assert.equal(parseCaseFilters(new URLSearchParams('member=abc')), null)
  assert.equal(parseCaseFilters(new URLSearchParams('type=ban&type=kick')), null)
  assert.ok(parseWarnChange({ userId: owner, reason: 'Spam', notify: false }))
  assert.equal(parseWarnChange({ userId: owner, reason: '  ', notify: false }), null)
  assert.equal(parseWarnChange({ userId: owner, reason: 'x'.repeat(301), notify: false }), null)
  assert.equal(parseWarnChange({ userId: owner, reason: 'ok', notify: false, extra: 1 }), null)
  assert.equal(caseTypeFor('timeout', 0), 'timeout_removed')
  assert.equal(caseTypeFor('ban', 0), 'ban')
})

type Call = { path: string; method: string; body?: unknown }

function fakeDiscord(options: { botPermissions?: bigint; memberRoles?: string[]; failRoleAssign?: boolean; incidents?: Record<string, unknown>; pending?: boolean } = {}) {
  const calls: Call[] = []
  const seenNonces = new Set<string>()
  const discord = async (path: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET'
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined
    calls.push({ path, method, body })
    const ok = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } })
    if (method === 'GET' && path === '/guilds/' + guildId) return ok({ owner_id: owner, incidents_data: options.incidents ?? null })
    if (method === 'GET' && path.endsWith('/roles')) return ok([
      { id: guildId, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: memberRole, name: 'Member', position: 1, managed: false, permissions: '0' },
      { id: botRole, name: 'Prism', position: 3, managed: true, permissions: String(options.botPermissions ?? ((1n << 28n) | (1n << 1n) | (1n << 2n) | (1n << 40n) | (1n << 5n))) },
      { id: highRole, name: 'Staff', position: 4, managed: false, permissions: '0' },
    ])
    if (method === 'GET' && path.endsWith('/members/' + botId)) return ok({ roles: [botRole] })
    if (method === 'GET' && path.includes('/members/')) return ok({ roles: options.memberRoles ?? [], ...(options.pending ? { pending: true } : {}) })
    if (method === 'POST' && path.endsWith('/messages')) {
      // Mirrors Discord's enforce_nonce: a repeated nonce returns the original message instead of a new one.
      const duplicate = seenNonces.has(body.nonce)
      seenNonces.add(body.nonce)
      return ok({ id: '1', duplicate })
    }
    if (method === 'PUT' && path.includes('/roles/')) return new Response(null, { status: options.failRoleAssign ? 403 : 204 })
    return new Response(null, { status: 204 })
  }
  return { calls, discord }
}

function deps(settings: SafetySettings | null, discord: SafetyDeps['discord'], recentJoins = 1, flagged = false) {
  const records: { entry: AuditEntry; retentionDays?: number }[] = []
  const value: SafetyDeps = {
    botId, discord, settings: async () => settings, recentJoins: async () => recentJoins, flaggedRecently: async () => flagged,
    record: async (_guild, entry, retentionDays) => { records.push({ entry, retentionDays }) }, now: () => Date.UTC(2026, 11, 3),
  }
  return { value, records }
}

function withSettings(change: Partial<{ [K in keyof SafetySettings]: Partial<SafetySettings[K]> }>) {
  const settings = defaultSafety()
  for (const [key, value] of Object.entries(change)) Object.assign(settings[key as keyof SafetySettings], value)
  return settings
}

const now = Date.UTC(2026, 11, 3)
const freshUser = idAt(now - 3_600_000)
const oldUser = idAt(now - 400 * 86_400_000)

test('joins do nothing for guilds with no saved settings', async () => {
  const { calls, discord } = fakeDiscord()
  const { value, records } = deps(null, discord)
  assert.deepEqual(await handleJoin(value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar }), { logEvents: false })
  assert.equal(calls.length, 0)
  assert.equal(records.length, 0)
})

test('immediate auto roles are given once and skip roles already held', async () => {
  const { calls, discord } = fakeDiscord({ memberRoles: [] })
  const settings = withSettings({ joinRoles: { enabled: true, roleIds: [memberRole] } })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  assert.equal(calls.filter(call => call.method === 'PUT').length, 1)
  assert.equal(records.length, 0)

  const again = fakeDiscord({ memberRoles: [memberRole] })
  await handleJoin({ ...value, discord: again.discord }, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  assert.equal(again.calls.filter(call => call.method === 'PUT').length, 0, 'a retried join does not re-assign')
})

test('delayed auto roles return a follow-up, and bots are skipped unless included', async () => {
  const { calls, discord } = fakeDiscord()
  const settings = withSettings({ joinRoles: { enabled: true, roleIds: [memberRole], delayMinutes: 10 } })
  const outcome = await handleJoin(deps(settings, discord).value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  assert.deepEqual(outcome.followUp, { kind: 'autorole', userId: oldUser, delaySeconds: 600 })
  assert.equal(calls.filter(call => call.method === 'PUT').length, 0)
  const bot = await handleJoin(deps(settings, discord).value, guildId, { id: 'j2', userId: oldUser, bot: true, avatar: customAvatar })
  assert.equal(bot.followUp, undefined)
  await handleSafetyEvent(deps(settings, discord).value, guildId, { kind: 'autorole', id: 'a1', userId: oldUser })
  assert.equal(calls.filter(call => call.method === 'PUT').length, 1)
})

test('auto roles record a clear failure when Prism lacks Manage Roles', async () => {
  const { calls, discord } = fakeDiscord({ botPermissions: 0n })
  const settings = withSettings({ joinRoles: { enabled: true, roleIds: [memberRole] } })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  assert.equal(calls.filter(call => call.method === 'PUT').length, 0)
  assert.equal(records[0]?.entry.eventType, 'autorole.failed')
  assert.match(String(records[0]?.entry.details.reason), /Manage Roles/)
})

test('auto roles above Prism are reported instead of attempted', async () => {
  const { calls, discord } = fakeDiscord()
  const settings = withSettings({ joinRoles: { enabled: true, roleIds: [memberRole, highRole] } })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  assert.deepEqual(calls.filter(call => call.method === 'PUT').map(call => call.path.split('/').at(-1)), [memberRole])
  assert.match(String(records[0]?.entry.details.reason), /Staff is not below Prism/)
})

test('raid protection flags a risky join, applies the action, records it, and holds auto roles', async () => {
  const { calls, discord } = fakeDiscord()
  const settings = withSettings({
    raidProtection: { enabled: true, action: 'timeout', threshold: 70 },
    joinRoles: { enabled: true, roleIds: [memberRole], holdFlagged: true },
  })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: freshUser, bot: false, avatar: defaultAvatar })
  const timeout = calls.find(call => call.method === 'PATCH')
  assert.ok(timeout && typeof (timeout.body as Record<string, unknown>).communication_disabled_until === 'string')
  assert.equal(calls.filter(call => call.method === 'PUT').length, 0, 'auto role is held')
  assert.deepEqual(records.map(item => [item.entry.eventType, item.entry.details.result]), [['raid.flagged', 'applied']])
})

test('raid protection without permission records the failure and takes no action', async () => {
  const { calls, discord } = fakeDiscord({ botPermissions: 1n << 28n })
  const settings = withSettings({ raidProtection: { enabled: true, action: 'ban', threshold: 70 } })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: freshUser, bot: false, avatar: defaultAvatar })
  assert.equal(calls.filter(call => call.method === 'PUT').length, 0)
  assert.match(String(records[0]?.entry.details.result), /lacks the ban permission/)
})

test('protected members are skipped by raid protection', async () => {
  const { calls, discord } = fakeDiscord({ memberRoles: [memberRole] })
  const settings = withSettings({ raidProtection: { enabled: true, action: 'kick', threshold: 70 }, immunityRoles: { roleIds: [memberRole] } })
  const { value, records } = deps(settings, discord)
  await handleJoin(value, guildId, { id: 'j1', userId: freshUser, bot: false, avatar: defaultAvatar })
  assert.equal(calls.filter(call => call.method === 'DELETE').length, 0)
  assert.equal(records[0]?.entry.details.result, 'skipped: protected member')
})

test('a join burst pauses invites once, keeping an existing DM pause', async () => {
  const dmUntil = new Date(now + 3_600_000).toISOString()
  const { calls, discord } = fakeDiscord({ incidents: { dms_disabled_until: dmUntil } })
  const settings = withSettings({ raidProtection: { enabled: true, action: 'log', threshold: 100, autoLockdown: true, burstJoins: 5, lockdownMinutes: 30 } })
  const { value, records } = deps(settings, discord, 6)
  await handleJoin(value, guildId, { id: 'j1', userId: oldUser, bot: false, avatar: customAvatar })
  const put = calls.find(call => call.path.endsWith('/incident-actions'))
  assert.equal((put?.body as Record<string, unknown>).dms_disabled_until, dmUntil)
  assert.equal((put?.body as Record<string, unknown>).invites_disabled_until, new Date(now + 30 * 60_000).toISOString())
  assert.equal(records.at(-1)?.entry.eventType, 'raid.lockdown')

  const active = fakeDiscord({ incidents: { invites_disabled_until: new Date(now + 60_000).toISOString() } })
  await handleJoin({ ...value, discord: active.discord }, guildId, { id: 'j2', userId: oldUser, bot: false, avatar: customAvatar })
  assert.equal(active.calls.filter(call => call.path.endsWith('/incident-actions')).length, 0, 'an active lockdown is not extended')
  assert.equal(lockdownActive({ invites_disabled_until: new Date(now - 1).toISOString() }, now), null)
})

test('server log events post once per event id and store metadata only, with retention', async () => {
  const { calls, discord } = fakeDiscord()
  const settings = withSettings({ serverLogs: { channelId: channel, events: { messages: true, members: false, roles: false, channels: false, voice: false }, retentionDays: 14 } })
  const { value, records } = deps(settings, discord)
  const event = { kind: 'message-delete' as const, id: 'delete:1', channelId: '1100000000000000012', messageId: '1100000000000000040',
    authorId: owner, authorRoles: [], bot: false, content: 'private text' }
  assert.deepEqual(await handleSafetyEvent(value, guildId, event), { logEvents: true })
  await handleSafetyEvent(value, guildId, event)
  const posts = calls.filter(call => call.method === 'POST')
  assert.equal(posts.length, 2)
  assert.equal((posts[0]!.body as { nonce: string }).nonce, (posts[1]!.body as { nonce: string }).nonce, 'retries reuse the nonce')
  assert.equal(records[0]?.retentionDays, 14)
  assert.equal(JSON.stringify(records).includes('private text'), false, 'message text is never recorded')
  await handleSafetyEvent(value, guildId, { ...event, id: 'delete:2', authorId: botId })
  assert.equal(calls.filter(call => call.method === 'POST').length, 2, 'Prism’s own messages are ignored')
})

test('auto roles wait for Membership Screening and keep a held high-risk join held when roles arrive later', async () => {
  const settings = withSettings({ joinRoles: { enabled: true, roleIds: [memberRole], delayMinutes: 0, holdFlagged: true } })
  const pending = fakeDiscord({ pending: true })
  await handleSafetyEvent(deps(settings, pending.discord).value, guildId, { kind: 'autorole', id: 'p1', userId: oldUser })
  assert.equal(pending.calls.filter(call => call.method === 'PUT').length, 0, 'no role before the rules are accepted')
  const passed = fakeDiscord()
  await handleSafetyEvent(deps(settings, passed.discord).value, guildId, { kind: 'autorole', id: 'p2', userId: oldUser })
  assert.equal(passed.calls.filter(call => call.method === 'PUT').length, 1)
  const held = fakeDiscord()
  await handleSafetyEvent(deps(settings, held.discord, 1, true).value, guildId, { kind: 'autorole', id: 'p3', userId: oldUser })
  assert.equal(held.calls.length, 0)
})

test('a rejected safety change says what to fix instead of a generic error', () => {
  const join = { ...defaultSafety().joinRoles, enabled: true }
  assert.equal(safetyProblem({ module: 'joinRoles', settings: join }), 'Choose at least one role to give, or turn off Give roles when a member joins.')
  const logs = { ...defaultSafety().serverLogs, events: { messages: true, members: false, roles: false, channels: false, voice: false } }
  assert.match(safetyProblem({ module: 'serverLogs', settings: logs }), /Choose a log channel/)
  assert.equal(safetyProblem({ module: 'raidProtection', settings: { ...defaultSafety().raidProtection, threshold: 5 } }),
    'Risk score must be a whole number from 10 to 100.')
  assert.equal(safetyProblem({ module: 'warnEscalation', settings: { ...defaultSafety().warnEscalation, timeoutMinutes: 50_000 } }),
    'Timeout length must be a whole number from 1 to 40,320.')
  assert.equal(safetyProblem({ module: 'immunityRoles', settings: { roleIds: Array.from({ length: 21 }, (_, i) => String(1400000000000000000n + BigInt(i))) } }),
    'Choose up to 20 protected roles.')
  assert.match(safetyProblem({ module: 'nope', settings: {} }), /Reload the page/)
  // Valid input never reaches safetyProblem, but if it did the answer is still safe to show.
  assert.ok(parseSafetyChange({ module: 'joinRoles', settings: defaultSafety().joinRoles }))
})
