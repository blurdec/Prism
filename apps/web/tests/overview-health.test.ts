import assert from 'node:assert/strict'
import { test } from 'node:test'
import { permissionBits as p } from '../lib/discord/permissions'
import { memberTrend } from '../lib/dashboard/member-trend'
import { collectAttention, type AttentionInput } from '../lib/dashboard/needs-attention'
import { adminRoleLimit, auditPermissions } from '../lib/dashboard/permission-audit'
import { deliverySummary, loadOverviewInsights, readAccountDeliveries, readAdminChanges, type SqlTag } from '../lib/dashboard/overview-insights'

const ids = { guild: '1100000000000000001', bot: '1100000000000000003', botRole: '1100000000000000005', other: '1100000000000000010' }
const required = p.VIEW_CHANNEL | p.SEND_MESSAGES | p.EMBED_LINKS | p.MANAGE_ROLES | p.MANAGE_GUILD
const role = (id: string, name: string, position: number, permissions: bigint, extra: Record<string, unknown> = {}) =>
  ({ id, name, position, managed: false, permissions: permissions.toString(), ...extra })
const everyone = role(ids.guild, '@everyone', 0, 0n)
const prism = role(ids.botRole, 'Prism', 5, required, { managed: true, tags: { bot_id: ids.bot } })

test('permission audit reports nothing for a healthy hierarchy', () => {
  const roles = [everyone, prism, role('1100000000000000020', 'Member', 1, p.SEND_MESSAGES)]
  assert.deepEqual(auditPermissions({ ownerId: '1', roles, botRoles: [ids.botRole] }, ids.guild, ids.bot), [])
})

test('permission audit finds missing permissions, unreachable roles, many admins and risky bot roles', () => {
  const weakPrism = { ...prism, permissions: (p.VIEW_CHANNEL | p.SEND_MESSAGES).toString() }
  const admins = Array.from({ length: adminRoleLimit + 1 }, (_, i) => role(`11000000000000001${i}0`, `Admin ${i}`, 10 + i, p.ADMINISTRATOR))
  const roles = [everyone, weakPrism, ...admins,
    role('1100000000000000030', 'Colour', 8, 0n),
    role(ids.other, 'OtherBot', 3, p.BAN_MEMBERS | p.MANAGE_WEBHOOKS, { managed: true, tags: { bot_id: '1100000000000000099' } }),
  ]
  const issues = auditPermissions({ ownerId: '1', roles, botRoles: [ids.botRole] }, ids.guild, ids.bot)
  assert.deepEqual(issues.find(i => i.kind === 'missing-permission'), { kind: 'missing-permission', permissions: ['Embed Links', 'Manage Roles', 'Manage Server'] })
  assert.deepEqual(issues.find(i => i.kind === 'role-below'), { kind: 'role-below', roles: ['Colour'] })
  const admin = issues.find(i => i.kind === 'admin-roles')
  assert.equal(admin?.kind === 'admin-roles' && admin.count, adminRoleLimit + 1)
  assert.deepEqual(issues.find(i => i.kind === 'dangerous-bot-role'), { kind: 'dangerous-bot-role', role: 'OtherBot', permissions: ['Manage Webhooks', 'Ban Members'] })
})

test('administrator on Prism covers all required permissions; admin roles at the limit are not flagged', () => {
  const admins = Array.from({ length: adminRoleLimit }, (_, i) => role(`11000000000000002${i}0`, `Admin ${i}`, 2, p.ADMINISTRATOR))
  const roles = [everyone, { ...prism, permissions: p.ADMINISTRATOR.toString(), position: 9 }, ...admins]
  assert.deepEqual(auditPermissions({ ownerId: '1', roles, botRoles: [ids.botRole] }, ids.guild, ids.bot), [])
})

const healthy: AttentionInput = {
  serverPath: '/dashboard/' + ids.guild, gateway: 'online', memberWorker: 'online',
  automod: { state: 'ready', value: [{ kind: 'content', enabled: true }, { kind: 'mentions', enabled: true }] },
  liveProviders: [{ name: 'Twitch', configured: true }], permissions: { state: 'ready', value: [] },
}

test('needs attention is empty when every source is healthy', () => {
  assert.deepEqual(collectAttention(healthy), [])
})

test('needs attention lists each problem with a direct fix link', () => {
  const items = collectAttention({
    ...healthy, gateway: 'unknown', memberWorker: 'unconfigured',
    automod: { state: 'ready', value: [{ kind: 'content', enabled: false }, { kind: 'mentions', enabled: true }] },
    liveProviders: [{ name: 'Twitch', configured: false }, { name: 'YouTube', configured: false }],
    permissions: { state: 'ready', value: [{ kind: 'missing-permission', permissions: ['Manage Roles'] }] },
  })
  assert.deepEqual(items.map(i => [i.id, i.status, i.href]), [
    ['gateway', 'not-reported', '/status'],
    ['member-relay', 'needs-setup', healthy.serverPath + '?view=welcome'],
    ['automod', 'issue', healthy.serverPath + '?view=anti-spam'],
    ['live-providers', 'needs-setup', healthy.serverPath + '?view=notifications'],
    ['permissions', 'issue', healthy.serverPath + '?view=setup'],
  ])
  assert.match(items[2]!.detail, /Spam content/)
  assert.match(items[4]!.detail, /Manage Roles/)
})

test('needs attention says Can’t check when Discord reads fail instead of inventing a result', () => {
  const items = collectAttention({ ...healthy, automod: { state: 'unavailable' }, permissions: { state: 'unconfigured' } })
  assert.deepEqual(items.map(i => [i.id, i.status]), [['automod', 'cant-check'], ['permissions', 'cant-check']])
})

test('a configured token alone cannot mark the Member Worker healthy', () => {
  for (const [state, expected] of [['waiting', 'not-reported'], ['stale', 'not-reported'], ['disconnected', 'issue'], ['unavailable', 'cant-check']] as const) {
    assert.deepEqual(collectAttention({ ...healthy, memberWorker: state }).map(item => [item.id, item.status]), [['member-relay', expected]])
  }
})

test('member trend needs setup without a relay, cannot check on read failure and never invents counts', () => {
  assert.deepEqual(memberTrend(false, [{ joined: 9, left: 9 }]), { state: 'needs-setup' })
  assert.deepEqual(memberTrend(true, null), { state: 'cant-check' })
  assert.deepEqual(memberTrend(true, []), { state: 'no-events' })
  assert.deepEqual(memberTrend(true, [{ joined: 2, left: 1 }, { joined: 3, left: 0 }]), { state: 'ready', joined: 5, left: 1 })
})

function fakeSql(rows: unknown[] | Error) {
  const calls: { text: string; values: unknown[] }[] = []
  const sql = ((strings: TemplateStringsArray, ...values: unknown[]) => {
    calls.push({ text: strings.join('$'), values })
    return rows instanceof Error ? Promise.reject(rows) : Promise.resolve(rows)
  }) as SqlTag
  return { sql, calls }
}

test('admin changes are scoped to the guild, limited to five and exclude member-only events', async () => {
  const { sql, calls } = fakeSql([{ id: '7', actor_id: '1100000000000000002', event_type: 'dashboard.settings_updated', created_at: new Date('2026-12-03T00:00:00Z') }])
  assert.deepEqual(await readAdminChanges(sql, ids.guild, 99), [{ id: '7', actorId: '1100000000000000002', eventType: 'dashboard.settings_updated', createdAt: '2026-12-03T00:00:00.000Z' }])
  assert.equal(calls[0]!.values[0], ids.guild)
  assert.equal(calls[0]!.values.at(-1), 5)
  assert.match(calls[0]!.text, /actor_id is not null/)
  assert.doesNotMatch(String(calls[0]!.values[1]), /ticket/)
})

test('account deliveries read the dispatcher queue, not the retired social_alerts view', async () => {
  const { sql, calls } = fakeSql([
    { platform: 'twitch', source: 'one', enabled: true, state: 'sent', updated_at: '2026-12-03T01:00:00Z' },
    { platform: 'youtube', source: 'UCx', enabled: true, state: 'failed', updated_at: '2026-12-03T00:00:00Z' },
    { platform: 'tiktok', source: 'three', enabled: false, state: null, updated_at: null },
  ])
  const rows = await readAccountDeliveries(sql, ids.guild)
  assert.match(calls[0]!.text, /prism_notifications\.twitch_rules/)
  assert.match(calls[0]!.text, /prism_notifications\.external_rules/)
  assert.doesNotMatch(calls[0]!.text, /social_alerts/)
  assert.deepEqual(calls[0]!.values, [ids.guild, ids.guild])
  assert.deepEqual(deliverySummary(rows), { activeAccounts: 2, sent: 1, failed: 1 })
  assert.equal(rows[2]!.updatedAt, null)
})

test('overview insights refuse guilds the viewer does not manage and report empty, unreadable and unconfigured data', async () => {
  const viewer = { id: '1100000000000000002', name: 'Admin', avatarUrl: null }
  const guild = { id: ids.guild, name: 'Test', iconUrl: null }
  const { sql, calls } = fakeSql([])
  assert.equal(await loadOverviewInsights({ viewer, guilds: [], selectedGuild: guild }, sql), null)
  assert.equal(await loadOverviewInsights({ viewer: null, guilds: [guild], selectedGuild: guild }, sql), null)
  assert.equal(calls.length, 0)
  assert.deepEqual(await loadOverviewInsights({ viewer, guilds: [guild], selectedGuild: guild }, sql),
    { adminChanges: { state: 'ready', value: [] }, deliveries: { state: 'ready', value: [] } })
  assert.deepEqual(await loadOverviewInsights({ viewer, guilds: [guild], selectedGuild: guild }, fakeSql(new Error('down')).sql),
    { adminChanges: { state: 'unavailable' }, deliveries: { state: 'unavailable' } })
  assert.deepEqual(await loadOverviewInsights({ viewer, guilds: [guild], selectedGuild: guild }, null),
    { adminChanges: { state: 'unconfigured' }, deliveries: { state: 'unconfigured' } })
})
