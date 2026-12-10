import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as readShop, POST as writeShop } from '../app/api/dashboard/shop-status/route'
import { GET as readTicketInsights } from '../app/api/dashboard/ticket-insights/route'
import { GET as readInviteInsights } from '../app/api/dashboard/invite-insights/route'
import { GET as readStickies, POST as writeSticky } from '../app/api/dashboard/sticky-messages/route'
import { GET as readBotProfile, POST as updateBotProfile } from '../app/api/dashboard/bot-profile/route'
import { GET as readTickets, PATCH as saveTickets, POST as ticketAction } from '../app/api/dashboard/tickets/route'
import { GET as readCommunity, POST as postCommunity } from '../app/api/dashboard/community/route'
import { PATCH as saveLevels } from '../app/api/dashboard/levels/route'
import { PATCH as saveAutomation } from '../app/api/dashboard/automation/route'
import { GET as readTranscriptLink } from '../app/api/transcripts/[ticketId]/route'
import { POST as relay } from '../app/api/webhooks/member-events/route'
import { POST as tick } from '../app/api/webhooks/community-tick/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { forgetDiscordIdentity } from '../lib/dashboard/discord'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { defaultCommunity, type Autoresponder } from '../lib/community/settings'
import { handleMessageEvent, type Runtime } from '../lib/community/runtime'
import type { DashboardConfig } from '../lib/dashboard/config'
import { signTranscriptLink } from '../lib/community/tickets'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1400000000000000001'
const guildId = '1400000000000000002'
const viewerId = '1400000000000000003'
const staffRole = '1400000000000000004'
const category = '1400000000000000005'
const highRole = '1400000000000000006'
const relayToken = 'test-relay-token'.repeat(3)
const sessionSecret = 'a1'.repeat(32)
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: sessionSecret,
  // Unreachable on purpose: these tests cover every path that must stop before the database.
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@127.0.0.1:1/fixture',
  PRISM_MEMBER_EVENTS_TOKEN: relayToken,
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })

function write(path: string, method: string, changes: unknown, token: string, requestOrigin = origin) {
  return new NextRequest(origin + path, {
    method, body: JSON.stringify({ guildId, changes }),
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: cookie(token) },
  })
}

// Discord fixture: the viewer manages the server; Prism's role has only View Channels and Send Messages
// and sits below `highRole`.
function discord(url: string, viewerPermissions: string) {
  const path = new URL(url).pathname.replace('/api/v10', '')
  if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
  if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: viewerPermissions }])
  if (path === `/guilds/${guildId}`) return Response.json({ id: guildId, owner_id: '1400000000000000099' })
  if (path === `/guilds/${guildId}/roles`) return Response.json([
    { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
    { id: staffRole, name: 'Staff', position: 1, permissions: '0', managed: false },
    { id: '1400000000000000007', name: 'Prism', position: 2, permissions: String((1n << 10n) | (1n << 11n)), managed: true },
    { id: highRole, name: 'Admins', position: 5, permissions: '8', managed: false },
  ])
  if (path === `/guilds/${guildId}/members/${viewerId}`) return Response.json({ roles: [highRole] })
  if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: ['1400000000000000007'] })
  if (path === `/channels/${category}`) return Response.json({ id: category, guild_id: guildId, name: 'Tickets', type: 4, permission_overwrites: [] })
  if (path === `/guilds/${guildId}/channels`) return Response.json([{ id: category, name: 'Tickets', type: 4, permission_overwrites: [] }])
  return null
}

test('Wave 2 dashboard routes require a session, same origin and valid input before any Discord request', async t => {
  assert.equal((await readTickets(new NextRequest(origin + '/api/dashboard/tickets?guildId=' + guildId))).status, 401)
  assert.equal((await readCommunity(new NextRequest(origin + '/api/dashboard/community?guildId=' + guildId))).status, 401)
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('No request may run for invalid input') })
  const tickets = defaultCommunity().tickets
  assert.equal((await saveTickets(write('/api/dashboard/tickets', 'PATCH', { module: 'tickets', settings: tickets }, 'origin', 'https://evil.test'))).status, 403)
  assert.equal((await saveTickets(write('/api/dashboard/tickets', 'PATCH', { module: 'tickets', settings: { ...tickets, enabled: true } }, 'bad-1'))).status, 400)
  assert.equal((await saveTickets(write('/api/dashboard/tickets', 'PATCH', { module: 'levels', settings: defaultCommunity().levels }, 'bad-2'))).status, 400, 'wrong module for the route')
  assert.equal((await ticketAction(write('/api/dashboard/tickets', 'POST', { action: 'delete' }, 'bad-3'))).status, 400)
  assert.equal((await postCommunity(write('/api/dashboard/community', 'POST', { kind: 'poll', requestId: 'req-00000001', channelId: guildId, question: '', answers: ['a'], hours: 1, multiselect: false }, 'bad-4'))).status, 400)
  assert.equal((await saveLevels(write('/api/dashboard/levels', 'PATCH', { module: 'levels', settings: { ...defaultCommunity().levels, cooldownSeconds: 1 } }, 'bad-5'))).status, 400)
  assert.equal((await saveAutomation(write('/api/dashboard/automation', 'PATCH', { module: 'customCommands', settings: [{ name: 'help', description: 'x', response: 'x', private: false, roleId: null }] }, 'bad-6'))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('members without Manage Server are refused without bot or database requests', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname
    assert.ok(path.endsWith('/users/@me') || path.endsWith('/users/@me/guilds'), 'only identity requests: ' + path)
    return Response.json(path.endsWith('/guilds') ? [] : { id: viewerId, username: 'fixture' })
  })
  assert.equal((await readTickets(new NextRequest(origin + '/api/dashboard/tickets?guildId=' + guildId, { headers: { Cookie: cookie('member-1') } }))).status, 403)
  assert.equal((await saveLevels(write('/api/dashboard/levels', 'PATCH', { module: 'levels', settings: defaultCommunity().levels }, 'member-2'))).status, 403)
  assert.equal((await postCommunity(write('/api/dashboard/community', 'POST', { kind: 'giveaway-end', giveawayId: '1' }, 'member-3'))).status, 403)
  assert.ok(fetchMock.mock.callCount() > 0)
})

test('Prism’s missing permissions and role position are refused before saving', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, String(1n << 5n))
    assert.ok(response, 'unexpected request ' + url)
    return response
  })
  const tickets = { ...defaultCommunity().tickets, enabled: true, categoryId: category, staffRoleId: staffRole }
  const refused = await saveTickets(write('/api/dashboard/tickets', 'PATCH', { module: 'tickets', settings: tickets }, 'perm-1'))
  assert.equal(refused.status, 403)
  assert.match((await refused.json()).error, /Manage Channels and Manage Roles/)
  const reward = await saveLevels(write('/api/dashboard/levels', 'PATCH', { module: 'levels', settings: { ...defaultCommunity().levels, rewards: [{ level: 5, roleId: staffRole }] } }, 'perm-2'))
  assert.equal(reward.status, 403)
  assert.match((await reward.json()).error, /Manage Roles/)
  const command = { name: 'vip', description: 'Get VIP', response: 'Done', private: true, roleId: staffRole }
  assert.equal((await saveAutomation(write('/api/dashboard/automation', 'PATCH', { module: 'customCommands', settings: [command] }, 'perm-3'))).status, 403)
  const restricted = { ...command, roleId: null, access: { channels: [category], roles: [] } }
  const forbiddenChannel = await saveAutomation(write('/api/dashboard/automation', 'PATCH', { module: 'customCommands', settings: [restricted] }, 'perm-command-channel'))
  assert.equal(forbiddenChannel.status, 403)
  assert.match((await forbiddenChannel.json()).error, /command access/)
  const wrongRole = { ...restricted, access: { channels: [], roles: [category] } }
  const forbiddenRole = await saveAutomation(write('/api/dashboard/automation', 'PATCH', { module: 'customCommands', settings: [wrongRole] }, 'perm-command-role'))
  assert.equal(forbiddenRole.status, 403)
  assert.match((await forbiddenRole.json()).error, /command access/)
  const poll = { kind: 'poll', requestId: 'req-00000002', channelId: category, question: 'Q?', answers: ['A', 'B'], hours: 1, multiselect: false }
  assert.equal((await postCommunity(write('/api/dashboard/community', 'POST', poll, 'perm-4'))).status, 403, 'not a text channel the viewer and Prism can use')
  const event = { kind: 'event', requestId: 'req-00000003', name: 'Night', description: '', location: 'Online', channelId: null,
    startsAt: new Date(Date.now() + 3_600_000).toISOString(), endsAt: new Date(Date.now() + 7_200_000).toISOString() }
  const eventResponse = await postCommunity(write('/api/dashboard/community', 'POST', event, 'perm-5'))
  assert.equal(eventResponse.status, 403)
  assert.match((await eventResponse.json()).error, /Create Events or Manage Events/)
})

test('transcript links are refused when unsigned, tampered or expired', async () => {
  const params = (url: string) => ({ params: Promise.resolve({ ticketId: new URL(url).pathname.split('/').pop()! }) })
  const unsigned = origin + '/api/transcripts/7?guild=' + guildId
  assert.equal((await readTranscriptLink(new NextRequest(unsigned), params(unsigned))).status, 404)
  const expired = signTranscriptLink(origin, sessionSecret, guildId, '7', viewerId, Date.now() - 120_000).url
  assert.equal((await readTranscriptLink(new NextRequest(expired), params(expired))).status, 404)
  const other = signTranscriptLink(origin, sessionSecret, guildId, '7', viewerId).url.replace('/7?', '/8?')
  const response = await readTranscriptLink(new NextRequest(other), params(other))
  assert.equal(response.status, 404)
  assert.equal(response.headers.get('cache-control'), 'no-store, private')
})

test('relay answers message events and giveaway checks safely without the database', async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('No Discord request is expected') })
  const post = (url: string, body: unknown, token = relayToken) => new Request(origin + url, {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  const message = { kind: 'message', id: '1400000000000000050', channelId: category, parentId: null, userId: viewerId, roles: [], xp: true, triggerId: null, server: 'Test' }
  assert.equal((await relay(post('/api/webhooks/member-events', { guildId, changes: message }, 'wrong'.repeat(10)))).status, 401)
  const answered = await relay(post('/api/webhooks/member-events', { guildId, changes: message }))
  assert.equal(answered.status, 200)
  assert.deepEqual(await answered.json(), { logEvents: false, messages: { xpCooldownSeconds: null, triggers: [] },
    features: { lobbyChannelId: null, chambers: false, starEmoji: null, antiNuke: false } })
  assert.equal((await relay(post('/api/webhooks/member-events', { guildId, changes: { ...message, triggerId: 'BAD' } }))).status, 400)
  assert.equal((await tick(post('/api/webhooks/community-tick', {}, 'wrong'.repeat(10)))).status, 401)
  const invalidHealth = post('/api/webhooks/community-tick', {})
  invalidHealth.headers.set('x-prism-member-gateway', 'invalid')
  assert.equal((await tick(invalidHealth)).status, 400)
  invalidHealth.headers.set('Authorization', 'Bearer wrong')
  assert.equal((await tick(invalidHealth)).status, 401)
  assert.equal((await tick(post('/api/webhooks/community-tick', {}))).status, 502, 'database unavailable is reported for a retry')

  // The scheduled GitHub Action calls the same jobs with CRON_SECRET; it can't report worker health.
  const cron = 'c'.repeat(40)
  t.after(() => { delete process.env.CRON_SECRET })
  process.env.CRON_SECRET = 'short-secret'
  assert.equal((await tick(post('/api/webhooks/community-tick', {}, 'short-secret'))).status, 401, 'a secret under 32 characters is never accepted')
  process.env.CRON_SECRET = cron
  assert.equal((await tick(post('/api/webhooks/community-tick', {}, 'wrong'.repeat(10)))).status, 401)
  const scheduled = post('/api/webhooks/community-tick', {}, cron)
  scheduled.headers.set('x-prism-member-gateway', 'invalid')
  assert.equal((await tick(scheduled)).status, 502, 'the gateway header is ignored for the scheduler and the jobs run')
  assert.equal((await tick(post('/api/webhooks/community-tick', {}))).status, 502, 'the worker token still works')
})


test('Sticky Messages and Bot Profile enforce a session, same origin, and Manage Server', async t => {
  const sticky = '/api/dashboard/sticky-messages'
  const profile = '/api/dashboard/bot-profile'
  assert.equal((await readStickies(new NextRequest(origin + sticky + '?guildId=' + guildId))).status, 401)
  assert.equal((await readBotProfile(new NextRequest(origin + profile + '?guildId=' + guildId))).status, 401)
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, '0')
    assert.ok(response, 'Only OAuth verification is allowed')
    return response
  })
  const rule = { channelId: category, content: 'Rules', cooldownSeconds: 60 }
  assert.equal((await writeSticky(write(sticky, 'POST', rule, 'test', 'https://example.test'))).status, 403)
  assert.equal((await writeSticky(write(sticky, 'POST', { ...rule, cooldownSeconds: 5 }, 'test'))).status, 400)
  assert.equal((await writeSticky(write(sticky, 'POST', rule, 'test'))).status, 403)
  assert.equal((await updateBotProfile(write(profile, 'POST', { avatar: 'https://example.test/a.png' }, 'test'))).status, 400)
  assert.equal((await updateBotProfile(write(profile, 'POST', { nick: 'Prism FM' }, 'test'))).status, 403)
})

test('Bot Profile patches only Prism’s current member and preserves Discord permission errors', async t => {
  const profile = '/api/dashboard/bot-profile'
  const path = '/guilds/' + guildId + '/members/@me'
  let patches = 0
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    if (new URL(url).pathname === '/api/v10' + path) {
      patches++
      assert.equal(init?.method, 'PATCH')
      assert.deepEqual(JSON.parse(String(init?.body)), { bio: 'Community bot' })
      return Response.json({ nick: null })
    }
    const response = discord(url, '32')
    assert.ok(response)
    return response
  })
  assert.equal((await updateBotProfile(write(profile, 'POST', { nick: 'Prism FM' }, 'manager'))).status, 403)
  const saved = await updateBotProfile(write(profile, 'POST', { bio: 'Community bot' }, 'manager'))
  assert.equal(saved.status, 200)
  assert.deepEqual(await saved.json(), { nick: '', bio: 'Community bot', nameStyle: null, hasAvatar: false, hasBanner: false, canChangeNickname: false })
  assert.equal(patches, 1)
})


test('Bot Profile maps a name style to the current guild member and checks the Discord response', async t => {
  const route = '/api/dashboard/bot-profile'
  const style = { fontId: 14, effectId: 2, colors: [0x7744cc, 0x33ddfe] }
  const updates: unknown[] = []
  let stored: { font_id: number; effect_id: number; colors: number[] } | null = null
  let acceptStyle = true
  let echoStyle = false
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname
    if (path.endsWith(`/guilds/${guildId}/members/@me`)) {
      assert.equal(init?.method, 'PATCH')
      const patch = JSON.parse(String(init?.body))
      updates.push(patch)
      if (acceptStyle) stored = patch.display_name_colors === null ? null
        : { font_id: patch.display_name_font_id, effect_id: patch.display_name_effect_id, colors: patch.display_name_colors }
      return Response.json(echoStyle ? { display_name_styles: stored } : {})
    }
    if (path.endsWith(`/guilds/${guildId}/members/${botId}`)) {
      return Response.json({ roles: ['1400000000000000007'], display_name_styles: stored })
    }
    const response = discord(url, '32')
    assert.ok(response)
    return response
  })

  const saved = await updateBotProfile(write(route, 'POST', { nameStyle: style }, 'style'))
  assert.equal(saved.status, 200)
  assert.deepEqual((await saved.json()).nameStyle, style)
  assert.deepEqual(updates[0], { display_name_font_id: 14, display_name_effect_id: 2, display_name_colors: style.colors })
  const fetched = await readBotProfile(new NextRequest(origin + route + '?guildId=' + guildId, { headers: { Cookie: cookie('style') } }))
  assert.equal(fetched.status, 200)
  assert.deepEqual((await fetched.json()).nameStyle, style)

  echoStyle = true
  acceptStyle = false
  assert.equal((await updateBotProfile(write(route, 'POST', { nameStyle: { ...style, fontId: 8 } }, 'style'))).status, 502)
  assert.equal((await updateBotProfile(write(route, 'POST', { nameStyle: null }, 'style'))).status, 502)
  acceptStyle = true
  const reset = await updateBotProfile(write(route, 'POST', { nameStyle: null }, 'style'))
  assert.equal(reset.status, 200)
  assert.equal((await reset.json()).nameStyle, null)
  assert.deepEqual(updates.at(-1), { display_name_font_id: null, display_name_effect_id: null, display_name_colors: null })
})

test('insights require server management and invite summaries do not return codes', async t => {
  const ticketUrl = origin + '/api/dashboard/ticket-insights?guildId=' + guildId
  const inviteUrl = origin + '/api/dashboard/invite-insights?guildId=' + guildId
  assert.equal((await readTicketInsights(new NextRequest(ticketUrl))).status, 401)
  assert.equal((await readInviteInsights(new NextRequest(inviteUrl))).status, 401)
  assert.equal((await readTicketInsights(new NextRequest(ticketUrl + '&days=90&days=7'))).status, 400)

  let viewerPermissions = '0'
  let metadata = true
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (new URL(url).pathname.endsWith('/guilds/' + guildId + '/invites')) {
      assert.equal(viewerPermissions, '32')
      return Response.json([{ code: 'never-return', inviter: { id: viewerId, username: 'fixture' }, ...(metadata ? { uses: 6 } : {}) }])
    }
    const response = discord(url, viewerPermissions)
    assert.ok(response)
    return response
  })
  const browserRequest = (url: string) => new NextRequest(url, { headers: { Cookie: cookie('analytics') } })
  assert.equal((await readTicketInsights(browserRequest(ticketUrl))).status, 403)
  assert.equal((await readInviteInsights(browserRequest(inviteUrl))).status, 403)

  viewerPermissions = '32'
  forgetDiscordIdentity('analytics') // identity is cached per viewer; a real permission change lands after the 2-minute TTL
  const response = await readInviteInsights(browserRequest(inviteUrl))
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  const report = await response.json()
  assert.equal(report.uses, 6)
  assert.equal(report.inviters[0].uses, 6)
  assert.ok(!JSON.stringify(report).includes('never-return'))

  metadata = false
  assert.equal((await readInviteInsights(browserRequest(inviteUrl))).status, 403)
})


test('Shop Status requires same-origin management and a manageable channel before writes', async t => {
  const path = '/api/dashboard/shop-status'
  const rule = { enabled: true, channelId: category, zone: 'UTC', days: [1], opens: '09:00', closes: '18:00', openName: 'open', closedName: 'closed' }
  assert.equal((await readShop(new NextRequest(origin + path + '?guildId=' + guildId))).status, 401)
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = discord(url, '32')
    assert.ok(response, 'No request beyond guild and permission checks')
    return response
  })
  assert.equal((await writeShop(write(path, 'POST', rule, 'shop', 'https://example.test'))).status, 403)
  assert.equal((await writeShop(write(path, 'POST', { ...rule, days: [] }, 'shop'))).status, 400)
  assert.equal((await writeShop(write(path, 'POST', rule, 'shop'))).status, 403)
})

test('Rays replies as plain text or as an embed, never pinging anyone, with the per-message nonce', async () => {
  const sent: { path: string; body: Record<string, unknown> }[] = []
  const rt: Runtime = { config: {} as DashboardConfig, botId: '1400000000000000099', origin,
    discord: async (path, init) => { sent.push({ path, body: JSON.parse(String(init?.body)) }); return Response.json({ id: '1' }) } }
  const rule: Autoresponder = { id: 'abcd1234', trigger: 'join', match: 'contains', response: 'Open #join', roleId: null, cooldownSeconds: 0, channelIds: [],
    enabled: true, ignoredChannelIds: [], requiredRoleIds: [], ignoredRoleIds: [], replyStyle: 'text', embedTitle: '', embedColor: '#a78bfa' }
  const event = { kind: 'message' as const, id: '1400000000000000050', channelId: category, parentId: null, userId: viewerId, roles: [], xp: false, triggerId: rule.id }
  const run = (value: Autoresponder) => handleMessageEvent(rt, guildId, 'Test', event, { ...defaultCommunity(), autoresponders: [value] })
  assert.deepEqual(await run(rule), { replied: true })
  assert.equal(sent[0]!.path, `/channels/${category}/messages`)
  assert.equal(sent[0]!.body.content, 'Open #join')
  assert.equal(sent[0]!.body.embeds, undefined)
  assert.deepEqual(await run({ ...rule, replyStyle: 'embed', embedTitle: 'How to join', embedColor: '#ff0080' }), { replied: true })
  assert.equal(sent[1]!.body.content, undefined)
  assert.deepEqual(sent[1]!.body.embeds, [{ title: 'How to join', description: 'Open #join', color: 0xff0080 }])
  assert.deepEqual(sent[1]!.body.allowed_mentions, { parse: [], replied_user: false })
  assert.deepEqual(sent[1]!.body.message_reference, { message_id: event.id, fail_if_not_exists: false })
  assert.equal(sent[1]!.body.nonce, sent[0]!.body.nonce)
  assert.equal(sent[1]!.body.enforce_nonce, true)
  await run({ ...rule, replyStyle: 'embed' })
  assert.deepEqual(sent[2]!.body.embeds, [{ description: 'Open #join', color: 0xa78bfa }], 'no title key when the title is blank')
  assert.deepEqual(await run({ ...rule, replyStyle: 'embed', enabled: true, ignoredChannelIds: [category] }), {}, 'conditions still apply to embeds')
  assert.equal(sent.length, 3)
})
