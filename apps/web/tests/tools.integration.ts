import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as listPresets, POST as writePreset } from '../app/api/dashboard/embed-presets/route'
import { GET as readShards, PATCH as saveShards, POST as adjustShards } from '../app/api/dashboard/shards/route'
import { POST as facetAction } from '../app/api/dashboard/profiles/route'
import { PATCH as saveChambers } from '../app/api/dashboard/chambers/route'
import { PATCH as saveStarboard } from '../app/api/dashboard/starboard/route'
import { POST as scheduleAction } from '../app/api/dashboard/scheduled/route'
import { PATCH as saveAutoDelete, POST as setSlowmode } from '../app/api/dashboard/auto-delete/route'
import { GET as readStaff, PATCH as saveStaff } from '../app/api/dashboard/staff/route'
import { PATCH as saveAntiNuke } from '../app/api/dashboard/anti-nuke/route'
import { POST as relay } from '../app/api/webhooks/member-events/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { defaultCommunity } from '../lib/community/settings'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1600000000000000001'
const guildId = '1600000000000000002'
const viewerId = '1600000000000000003'
const textChannel = '1600000000000000004'
const voiceChannel = '1600000000000000005'
const category = '1600000000000000006'
const viewerRole = '1600000000000000007'
const prismRole = '1600000000000000008'
const relayToken = 'test-relay-token'.repeat(3)
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'b2'.repeat(32),
  // Unreachable on purpose: these tests cover every path that must stop before the database.
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@127.0.0.1:1/fixture',
  PRISM_MEMBER_EVENTS_TOKEN: relayToken,
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
const defaults = defaultCommunity()
const uuid = '0f8fad5b-d9cb-469f-a165-70867728950e'

function write(path: string, method: string, changes: unknown, token: string, requestOrigin = origin) {
  return new NextRequest(origin + path, {
    method, body: JSON.stringify({ guildId, changes }),
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: cookie(token) },
  })
}

// Discord fixture: the viewer is an Administrator; Prism can only view channels and send messages.
function discord(url: string, viewerPermissions: string, viewerRolePermissions = '8') {
  const path = new URL(url).pathname.replace('/api/v10', '')
  if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
  if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: viewerPermissions }])
  if (path === `/guilds/${guildId}`) return Response.json({ id: guildId, owner_id: '1600000000000000099' })
  if (path === `/guilds/${guildId}/roles`) return Response.json([
    { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
    { id: prismRole, name: 'Prism', position: 1, permissions: String((1n << 10n) | (1n << 11n)), managed: true },
    { id: viewerRole, name: 'Admins', position: 5, permissions: viewerRolePermissions, managed: false },
  ])
  if (path === `/guilds/${guildId}/members/${viewerId}`) return Response.json({ roles: [viewerRole] })
  if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: [prismRole] })
  if (path === `/guilds/${guildId}/channels`) return Response.json([
    { id: textChannel, name: 'general', type: 0, permission_overwrites: [] },
    { id: voiceChannel, name: 'Lobby', type: 2, permission_overwrites: [] },
    { id: category, name: 'Chambers', type: 4, permission_overwrites: [] },
  ])
  if (path === `/channels/${textChannel}`) return Response.json({ id: textChannel, guild_id: guildId, name: 'general', type: 0, permission_overwrites: [] })
  return null
}

test('Wave 3 routes require a session, the same origin and valid input before any request', async t => {
  assert.equal((await readShards(new NextRequest(origin + '/api/dashboard/shards?guildId=' + guildId))).status, 401)
  assert.equal((await readStaff(new NextRequest(origin + '/api/dashboard/staff?guildId=' + guildId))).status, 401)
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('No request may run for invalid input') })
  assert.equal((await saveShards(write('/api/dashboard/shards', 'PATCH', { module: 'shards', settings: defaults.shards }, 'o', 'https://evil.test'))).status, 403)
  assert.equal((await saveShards(write('/api/dashboard/shards', 'PATCH', { module: 'shards', settings: { ...defaults.shards, maxBet: 1 } }, 'bad-1'))).status, 400)
  assert.equal((await saveShards(write('/api/dashboard/shards', 'PATCH', { module: 'staff', settings: defaults.staff }, 'bad-2'))).status, 400, 'wrong module for the route')
  assert.equal((await adjustShards(write('/api/dashboard/shards', 'POST', { userId: viewerId, amount: 0, reason: 'x', requestId: uuid }, 'bad-3'))).status, 400)
  assert.equal((await facetAction(write('/api/dashboard/profiles', 'POST', { action: 'steal', facetId: 'aaaa1111', userId: viewerId }, 'bad-4'))).status, 400)
  assert.equal((await scheduleAction(write('/api/dashboard/scheduled', 'POST', { action: 'create', requestId: uuid, channelId: textChannel, content: 'x', runAt: new Date().toISOString(), repeatHours: 0 }, 'bad-5'))).status, 400)
  assert.equal((await setSlowmode(write('/api/dashboard/auto-delete', 'POST', { channelId: textChannel, seconds: 21601 }, 'bad-6'))).status, 400)
  assert.equal((await saveStaff(write('/api/dashboard/staff', 'PATCH', { module: 'staff', settings: { managers: [{ roleId: viewerRole, modules: ['antiNuke'] }] } }, 'bad-7'))).status, 400)
  assert.equal((await saveAntiNuke(write('/api/dashboard/anti-nuke', 'PATCH', { module: 'antiNuke', settings: { ...defaults.antiNuke, threshold: 1 } }, 'bad-8'))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('members without Manage Server or a Manager role are refused, and admin-only modules never accept Manager roles', async t => {
  const paths: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname
    paths.push(path)
    assert.ok(path.endsWith('/users/@me') || path.endsWith('/users/@me/guilds'), 'only identity requests: ' + path)
    return Response.json(path.endsWith('/guilds') ? [{ id: guildId, name: 'Test server', permissions: '0' }] : { id: viewerId, username: 'fixture' })
  })
  // The Manager lookup reads the (unreachable) settings database and fails closed.
  const shards = await readShards(new NextRequest(origin + '/api/dashboard/shards?guildId=' + guildId, { headers: { Cookie: cookie('member-1') } }))
  assert.equal(shards.status, 403)
  assert.match((await shards.json()).error, /Prism Manager role/)
  const staff = await saveStaff(write('/api/dashboard/staff', 'PATCH', { module: 'staff', settings: defaults.staff }, 'member-2'))
  assert.equal(staff.status, 403)
  assert.match((await staff.json()).error, /Manage Server/)
  assert.equal((await saveAntiNuke(write('/api/dashboard/anti-nuke', 'PATCH', { module: 'antiNuke', settings: defaults.antiNuke }, 'member-3'))).status, 403)
  assert.ok(paths.length > 0)
})

test('missing permissions for the viewer or Prism are refused before saving', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, String(1n << 5n))
    assert.ok(response, 'unexpected request ' + url)
    return response
  })
  const chambers = { ...defaults.chambers, enabled: true, lobbyChannelId: voiceChannel, categoryId: category }
  const chamber = await saveChambers(write('/api/dashboard/chambers', 'PATCH', { module: 'chambers', settings: chambers }, 'perm-1'))
  assert.equal(chamber.status, 403)
  assert.match((await chamber.json()).error, /Move Members/)
  const starboard = await saveStarboard(write('/api/dashboard/starboard', 'PATCH', { module: 'starboard', settings: { ...defaults.starboard, enabled: true, channelId: textChannel } }, 'perm-2'))
  assert.equal(starboard.status, 403)
  assert.match((await starboard.json()).error, /Read Message History/)
  const rules = { rules: [{ id: 'aaaa1111', channelId: textChannel, afterMinutes: 60, keepPinned: true }] }
  const autoDelete = await saveAutoDelete(write('/api/dashboard/auto-delete', 'PATCH', { module: 'autoDelete', settings: rules }, 'perm-3'))
  assert.equal(autoDelete.status, 403)
  assert.match((await autoDelete.json()).error, /Manage Messages/)
  const slowmode = await setSlowmode(write('/api/dashboard/auto-delete', 'POST', { channelId: textChannel, seconds: 30 }, 'perm-4'))
  assert.equal(slowmode.status, 403)
  assert.match((await slowmode.json()).error, /Manage Channels/)
  const guard = await saveAntiNuke(write('/api/dashboard/anti-nuke', 'PATCH', { module: 'antiNuke', settings: { ...defaults.antiNuke, enabled: true, logChannelId: textChannel } }, 'perm-5'))
  assert.equal(guard.status, 403)
  assert.match((await guard.json()).error, /View Audit Log/)
})

test('Anti-nuke changes need the owner or an Administrator, not only Manage Server', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, String(1n << 5n), String(1n << 5n))
    assert.ok(response, 'unexpected request ' + url)
    return response
  })
  const response = await saveAntiNuke(write('/api/dashboard/anti-nuke', 'PATCH', { module: 'antiNuke', settings: defaults.antiNuke }, 'admin-1'))
  assert.equal(response.status, 403)
  assert.match((await response.json()).error, /owner or an Administrator/)
})

test('relay answers voice, reaction and audit log events with feature rules without the database', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('No Discord request is expected') })
  const post = (body: unknown) => new Request(origin + '/api/webhooks/member-events', {
    method: 'POST', headers: { Authorization: 'Bearer ' + relayToken, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const expected = { logEvents: false, messages: { xpCooldownSeconds: null, triggers: [] }, features: { lobbyChannelId: null, chambers: false, starEmoji: null, antiNuke: false } }
  for (const event of [
    { kind: 'voice', id: 'voice:1', userId: viewerId, name: 'Sam', joinedId: voiceChannel, leftId: null, leftEmpty: false },
    { kind: 'reaction', id: 'star:1', channelId: textChannel, messageId: '1600000000000000050', parentId: null },
    { kind: 'audit', id: '1600000000000000051', actionType: 12, actorId: viewerId, targetId: null },
  ]) {
    const response = await relay(post({ guildId, changes: { ...event, server: 'Test' } }))
    assert.equal(response.status, 200, event.kind)
    assert.deepEqual(await response.json(), expected)
  }
  assert.equal((await relay(post({ guildId, changes: { kind: 'voice', id: 'v', userId: 'x' } }))).status, 400)
})


test('custom panel templates keep server scope and reject anonymous and cross-origin access', async t => {
  const path = '/api/dashboard/embed-presets'
  assert.equal((await listPresets(new NextRequest(origin + path + '?guildId=' + guildId))).status, 401)
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, '0')
    assert.ok(response)
    return response
  })
  const change = { action: 'save', name: 'Notice', template: { content: '', title: 'Notice', description: '', color: '#a78bfa' } }
  assert.equal((await writePreset(write(path, 'POST', change, 'presets', 'https://evil.test'))).status, 403)
  assert.equal((await writePreset(write(path, 'POST', { ...change, name: '' }, 'presets'))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
  assert.equal((await writePreset(write(path, 'POST', change, 'presets'))).status, 403)
})
