import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { POST } from '../app/api/dashboard/resources/route'
import { changeDiscordResource, ResourceError } from '../lib/dashboard/discord-resources'
import { parseResourceChange } from '../lib/dashboard/resource-changes'
import { permissionBits } from '../lib/discord/permissions'

const ids = {
  guild: '1100000000000000001', viewer: '1100000000000000002', bot: '1100000000000000003',
  actorRole: '1100000000000000004', botRole: '1100000000000000005', memberRole: '1100000000000000006',
  channel: '1100000000000000007', member: '1100000000000000008', owner: '1100000000000000009',
}
const config = { discordBotId: ids.bot, discordBotToken: 'fixture' }
const root = '/api/v10/guilds/' + ids.guild
const allow = permissionBits.MANAGE_ROLES | permissionBits.MANAGE_CHANNELS | permissionBits.VIEW_CHANNEL | permissionBits.SEND_MESSAGES | permissionBits.MODERATE_MEMBERS

test('validates safe resource changes and limits', () => {
  assert.equal(parseResourceChange({ kind: 'role-create', name: 'helper', color: '#123456', permissions: ['3'] }), null)
  assert.equal(parseResourceChange({ kind: 'channel-edit', id: ids.channel, parentId: null, slowmode: 21_601 }), null)
  assert.equal(parseResourceChange({ kind: 'channel-create', name: 'category', type: 4, parentId: ids.channel }), null)
  assert.deepEqual(parseResourceChange({ kind: 'role-create', name: '  Helper  ', color: '#123456', permissions: ['11'] }),
    { kind: 'role-create', name: 'Helper', color: '#123456', permissions: ['11'] })
})

test('requires a same-origin authenticated session before admin writes', async () => {
  const origin = 'https://prism-bot-community.vercel.app'
  Object.assign(process.env, {
    DISCORD_APPLICATION_ID: ids.bot, DISCORD_CLIENT_SECRET: 'fixture',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DASHBOARD_SESSION_SECRET: 'd2'.repeat(32),
  })
  const url = origin + '/api/dashboard/resources'
  assert.equal((await POST(new NextRequest(url, { method: 'POST' }))).status, 403)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: origin } }))).status, 401)
})

test('checks hierarchy, permissions, destination guild and name before modifying Discord', async t => {
  const writes: { path: string; method: string; payload: unknown }[] = []
  let channelGuild = ids.guild
  let actorPermission = allow
  let explicitSend = false
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const { pathname } = new URL(input)
    if (init?.method && init.method !== 'GET') {
      writes.push({ path: pathname, method: init.method, payload: typeof init.body === 'string' ? JSON.parse(init.body) : undefined })
      assert.match((init.headers as Record<string, string>)['X-Audit-Log-Reason'] ?? '', /Prism%20Dashboard/)
      return new Response(null, { status: 204 })
    }
    if (pathname === root) return Response.json({ owner_id: ids.owner })
    if (pathname === root + '/roles') return Response.json([
      { id: ids.guild, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: ids.actorRole, name: 'Admin assistant', position: 9, managed: false, permissions: actorPermission.toString() },
      { id: ids.botRole, name: 'Prism', position: 8, managed: true, permissions: allow.toString() },
      { id: ids.memberRole, name: 'Member', position: 1, managed: false, permissions: permissionBits.SEND_MESSAGES.toString() },
    ])
    if (pathname === root + '/members/' + ids.viewer) return Response.json({ roles: [ids.actorRole] })
    if (pathname === root + '/members/' + ids.bot) return Response.json({ roles: [ids.botRole] })
    if (pathname === root + '/members/' + ids.member) return Response.json({ roles: [ids.memberRole] })
    if (pathname.endsWith('/channels/' + ids.channel)) return Response.json({
      id: ids.channel, name: 'general', type: 0, guild_id: channelGuild,
      permission_overwrites: explicitSend ? [{ id: ids.guild, type: 0, allow: permissionBits.SEND_MESSAGES.toString(), deny: '0' }] : [],
    })
    return new Response(null, { status: 404 })
  })
  const apply: typeof changeDiscordResource = changeDiscordResource
  const deny = (status: number) => (err: unknown) => err instanceof ResourceError && err.status === status
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'role-delete', id: ids.botRole, confirm: 'Prism' }), deny(403))
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'role-delete', id: ids.memberRole, confirm: 'Wrong name' }), deny(409))
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'role-position', id: ids.memberRole, position: 8 }), deny(403))
  actorPermission &= ~permissionBits.SEND_MESSAGES
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'role-member', id: ids.memberRole, userId: ids.member, grant: true }), deny(403))
  actorPermission = allow
  channelGuild = ids.owner
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'channel-delete', id: ids.channel, confirm: 'general' }), deny(404))
  channelGuild = ids.guild
  explicitSend = true
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'channel-lock', id: ids.channel, locked: true }), deny(409))
  assert.equal(writes.length, 0)

  explicitSend = false
  await apply(config, ids.guild, ids.viewer, { kind: 'channel-lock', id: ids.channel, locked: true })
  assert.equal((writes[0]?.payload as { deny: string }).deny, permissionBits.SEND_MESSAGES.toString())
  await apply(config, ids.guild, ids.viewer, { kind: 'role-member', id: ids.memberRole, userId: ids.member, grant: true })
  assert.deepEqual(writes[1], { path: root + '/members/' + ids.member + '/roles/' + ids.memberRole, method: 'PUT', payload: undefined })
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'moderation', action: 'kick', userId: ids.member, minutes: 0, reason: 'Test' }), deny(403))
  await apply(config, ids.guild, ids.viewer, { kind: 'moderation', action: 'timeout', userId: ids.member, minutes: 0, reason: 'Test' })
  assert.deepEqual(writes[2], { path: root + '/members/' + ids.member, method: 'PATCH', payload: { communication_disabled_until: null } })
  // Protected roles block dashboard moderation before Discord is called.
  await assert.rejects(apply(config, ids.guild, ids.viewer, { kind: 'moderation', action: 'timeout', userId: ids.member, minutes: 10, reason: 'Test' },
    { immunityRoleIds: [ids.memberRole] }), deny(403))
  assert.equal(writes.length, 3)

  const override = { kind: 'channel-override', id: ids.channel, roleId: ids.memberRole, bit: '11', previous: 'inherit', mode: 'deny' } as const
  assert.equal(parseResourceChange({ ...override, bit: '3' }), null)
  assert.equal(parseResourceChange({ ...override, mode: 'admin' }), null)
  await assert.rejects(apply(config, ids.guild, ids.viewer, { ...override, roleId: ids.botRole }), deny(403))
  await assert.rejects(apply(config, ids.guild, ids.viewer, { ...override, previous: 'allow' }), deny(409))
  await apply(config, ids.guild, ids.viewer, override)
  assert.deepEqual(writes[3]?.payload, { type: 0, allow: '0', deny: '2048' })
  explicitSend = true
  await apply(config, ids.guild, ids.viewer, { ...override, roleId: ids.guild, bit: '10' })
  assert.deepEqual(writes[4]?.payload, { type: 0, allow: '2048', deny: '1024' })
  await apply(config, ids.guild, ids.viewer, { ...override, roleId: ids.guild, previous: 'allow', mode: 'inherit' })
  assert.equal(writes[5]?.method, 'DELETE')
})

test('returns the name Discord saved, which can differ from the requested one', async t => {
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const { pathname } = new URL(input)
    if (init?.method === 'POST' && pathname === root + '/channels') return Response.json({ id: ids.channel, name: 'team-chat', type: 0 })
    if (pathname === root) return Response.json({ owner_id: ids.owner })
    if (pathname === root + '/roles') return Response.json([
      { id: ids.guild, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: ids.actorRole, name: 'Admin assistant', position: 9, managed: false, permissions: allow.toString() },
      { id: ids.botRole, name: 'Prism', position: 8, managed: true, permissions: allow.toString() },
    ])
    if (pathname === root + '/members/' + ids.viewer) return Response.json({ roles: [ids.actorRole] })
    if (pathname === root + '/members/' + ids.bot) return Response.json({ roles: [ids.botRole] })
    return new Response(null, { status: 404 })
  })
  const saved = await changeDiscordResource(config, ids.guild, ids.viewer, { kind: 'channel-create', name: 'Team Chat', type: 0, parentId: null })
  assert.deepEqual(saved, { name: 'team-chat' })
})

test('bans a user who already left by ID, and says kick or timeout need someone still in the server', async t => {
  const moderate = allow | permissionBits.BAN_MEMBERS | permissionBits.KICK_MEMBERS
  const writes: { path: string; method: string }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const { pathname } = new URL(input)
    if (init?.method && init.method !== 'GET') { writes.push({ path: pathname, method: init.method }); return new Response(null, { status: 204 }) }
    if (pathname === root) return Response.json({ owner_id: ids.owner })
    if (pathname === root + '/roles') return Response.json([
      { id: ids.guild, name: '@everyone', position: 0, managed: false, permissions: '0' },
      { id: ids.actorRole, name: 'Moderator', position: 9, managed: false, permissions: moderate.toString() },
      { id: ids.botRole, name: 'Prism', position: 8, managed: true, permissions: moderate.toString() },
    ])
    if (pathname === root + '/members/' + ids.viewer) return Response.json({ roles: [ids.actorRole] })
    if (pathname === root + '/members/' + ids.bot) return Response.json({ roles: [ids.botRole] })
    // ids.member left the server: Discord answers 404 Unknown Member.
    return Response.json({ code: 10007, message: 'Unknown Member' }, { status: 404 })
  })
  const deny = (status: number, message: RegExp) => (err: unknown) => err instanceof ResourceError && err.status === status && message.test(err.message)
  const change = (action: 'ban' | 'kick' | 'timeout') => ({ kind: 'moderation', action, userId: ids.member, minutes: action === 'timeout' ? 10 : 0, reason: 'Raid' }) as const
  await assert.rejects(changeDiscordResource(config, ids.guild, ids.viewer, change('kick')), deny(404, /not in this server/))
  await assert.rejects(changeDiscordResource(config, ids.guild, ids.viewer, change('timeout')), deny(404, /not in this server/))
  assert.equal(writes.length, 0)
  await changeDiscordResource(config, ids.guild, ids.viewer, change('ban'))
  assert.deepEqual(writes, [{ path: root + '/bans/' + ids.member, method: 'PUT' }])
  // The owner, Prism and the moderator stay off limits even when Discord can't find them as members.
  for (const userId of [ids.owner, ids.bot, ids.viewer]) {
    await assert.rejects(changeDiscordResource(config, ids.guild, ids.viewer, { ...change('ban'), userId }), deny(403, /below both/))
  }
  assert.equal(writes.length, 1)
})
