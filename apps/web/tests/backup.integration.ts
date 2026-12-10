import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import postgres from 'postgres'
import { GET as exportSettings, POST as restoreSettings } from '../app/api/dashboard/backup/route'
import { buildBackup, planRestore } from '../lib/dashboard/backup'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { defaultCommunity } from '../lib/community/settings'
import { permissionBits as p } from '../lib/discord/permissions'
import { defaultSafety } from '../lib/safety/settings'
import { parseLiveAlertsBackup } from '../lib/dashboard/backup'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const botId = '1960000000000000001'
const guildId = '1960000000000000002'
const viewerId = '1960000000000000003'
const logChannel = '1960000000000000010'
const missingRole = '1960000000000000011'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'f6'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })

const logs = { ...defaultSafety().serverLogs, channelId: logChannel, events: { messages: true, members: false, roles: false, channels: false, voice: false } }
const joinRoles = { ...defaultSafety().joinRoles, enabled: true, roleIds: [missingRole] }

test('a backup keeps only stored, valid modules and never defaults or unknown keys', () => {
  const backup = buildBackup(guildId, { serverLogs: logs, raidProtection: { broken: true }, musicSetup: { channelId: logChannel }, secretThing: 'x' }, new Date('2026-12-05T00:00:00Z'))
  assert.deepEqual(backup, { format: 'prism-settings', version: 1, exportedAt: '2026-12-05T00:00:00.000Z', guildId, modules: { serverLogs: logs } })
})

test('a restore applies modules whose roles and channels exist and skips the rest whole', () => {
  const file = { format: 'prism-settings', version: 1, exportedAt: '', guildId: '1960000000000000099', modules: {
    serverLogs: logs, joinRoles, levels: { enabled: 'yes' }, bogus: {},
    tickets: { ...defaultCommunity().tickets, panelChannelId: logChannel, panelMessageId: '1960000000000000077' },
  } }
  const plan = planRestore(file, guildId, new Set([logChannel]))!
  assert.deepEqual(Object.keys(plan.apply).sort(), ['serverLogs', 'tickets'])
  assert.equal((plan.apply.tickets as { panelMessageId: unknown }).panelMessageId, null, 'a panel from another server is not reused')
  assert.deepEqual(plan.skipped.map(item => item.module).sort(), ['bogus', 'joinRoles', 'levels'])
  assert.equal(planRestore({ format: 'other' }, guildId, new Set()), null)
})

test('greeting messages travel as one entry and are checked like any module', () => {
  const welcome = { kind: 'welcome', enabled: true, channelId: logChannel, format: 'embed', body: 'Hi {member}', title: 'Welcome', color: '#a5a1ff',
    banner: '', avatar: true, card: false, footer: '', ping: false, includeBots: false }
  const dm = { ...welcome, kind: 'welcome-dm', channelId: '' }
  assert.equal((buildBackup(guildId, {}, new Date(0), [welcome, { broken: true }]).modules.greetings as unknown[]).length, 1, 'only the broken message is left out')
  assert.deepEqual(buildBackup(guildId, {}, new Date(0), [{ broken: true }]).modules, {})
  assert.equal((buildBackup(guildId, {}, new Date(0), [welcome, dm]).modules.greetings as unknown[]).length, 2)
  const file = (greetings: unknown) => ({ format: 'prism-settings', version: 1, exportedAt: '', guildId: '1960000000000000099', modules: { greetings } })
  assert.deepEqual(Object.keys(planRestore(file([welcome, dm]), guildId, new Set([logChannel]))!.apply), ['greetings'])
  assert.deepEqual(planRestore(file([welcome]), guildId, new Set())!.skipped.map(item => item.module), ['greetings'], 'a missing channel skips it')
  assert.deepEqual(planRestore(file([welcome, welcome]), guildId, new Set([logChannel]))!.skipped.map(item => item.module), ['greetings'], 'a kind appears once')
  const form = { id: 'staffapp', enabled: true, title: 'Staff', description: '', buttonLabel: 'Apply',
    questions: [{ label: 'Why?', style: 'short', required: true, placeholder: '' }],
    reviewChannelId: logChannel, approveRoleId: null, panelChannelId: '1960000000000000088', panelMessageId: '1960000000000000077' }
  const forms = planRestore({ ...file([welcome]), modules: { forms: { forms: [form] } } }, guildId, new Set([logChannel]))!
  assert.deepEqual(forms.apply.forms, { forms: [{ ...form, panelChannelId: null, panelMessageId: null }] }, 'form panels are published again in a new server')
})

test('export and restore need a session and the same origin before any request', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request') })
  assert.equal((await exportSettings(new NextRequest(origin + '/api/dashboard/backup?guildId=' + guildId))).status, 401)
  const post = (body: unknown, from = origin) => restoreSettings(new NextRequest(origin + '/api/dashboard/backup', {
    method: 'POST', body: JSON.stringify({ guildId, changes: body }), headers: { 'Content-Type': 'application/json', Origin: from, Cookie: cookie('a') } }))
  assert.equal((await post({ format: 'prism-settings', version: 1, modules: {} }, 'https://example.test')).status, 403)
  assert.equal((await post({ hello: 'world' })).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('restore writes only the valid modules and keeps the others stored', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  const keep = { ...defaultSafety().raidProtection, enabled: true }
  // Another test in this file adds live alert accounts; start without them so a rerun on the same database passes.
  await sql`delete from prism_notifications.twitch_rules where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  await sql`insert into prism.guilds (guild_id, name, settings_json) values (${guildId}, 'Test', ${sql.json({ raidProtection: keep })})
    on conflict (guild_id) do update set settings_json = excluded.settings_json`
  const commandWrites: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: String(p.MANAGE_GUILD) }])
    if (path === `/guilds/${guildId}/roles`) return Response.json([{ id: guildId, name: '@everyone' }])
    if (path === `/guilds/${guildId}/channels`) return Response.json([{ id: logChannel, name: 'logs' }])
    if (path.startsWith(`/applications/${botId}/guilds/${guildId}/commands`)) {
      if (init?.method && init.method !== 'GET') commandWrites.push(init.method)
      return init?.method ? Response.json({ id: '1960000000000000050' }) : Response.json([])
    }
    return new Response(null, { status: 404 })
  })
  await sql`delete from prism_greetings.rules where guild_id = ${guildId}`
  const goodbye = { kind: 'goodbye', enabled: true, channelId: logChannel, format: 'text', body: 'Bye {username}', title: '', color: '#a5a1ff',
    banner: '', avatar: false, card: false, footer: '', ping: false, includeBots: false }
  const file = { format: 'prism-settings', version: 1, exportedAt: '', guildId, modules: { serverLogs: logs, joinRoles, modCommands: { enabled: true }, greetings: [goodbye] } }
  const response = await restoreSettings(new NextRequest(origin + '/api/dashboard/backup', {
    method: 'POST', body: JSON.stringify({ guildId, changes: file }), headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie('r1') } }))
  assert.equal(response.status, 200)
  const body = await response.json()
  assert.deepEqual(body.restored.sort(), ['greetings', 'modCommands', 'serverLogs'])
  const [greeting] = await sql<{ settings: unknown }[]>`select settings from prism_greetings.rules where guild_id = ${guildId} and kind = 'goodbye'`
  assert.deepEqual(greeting!.settings, goodbye)
  assert.deepEqual(body.skipped.map((item: { module: string }) => item.module), ['joinRoles'])
  const [row] = await sql<{ settings_json: Record<string, unknown> }[]>`select settings_json from prism.guilds where guild_id = ${guildId}`
  assert.deepEqual(row!.settings_json.serverLogs, logs)
  assert.deepEqual(row!.settings_json.raidProtection, keep, 'modules outside the file are untouched')
  assert.equal('joinRoles' in row!.settings_json, false)
  assert.ok(commandWrites.length > 0, 'moderation commands are registered after the restore')

  const exported = await exportSettings(new NextRequest(origin + '/api/dashboard/backup?guildId=' + guildId, { headers: { Cookie: cookie('r2') } }))
  assert.equal(exported.status, 200)
  assert.match(exported.headers.get('Content-Disposition') ?? '', /attachment; filename="prism-settings-/)
  assert.deepEqual(Object.keys((await exported.json()).modules).sort(), ['greetings', 'modCommands', 'raidProtection', 'serverLogs'])
})

const template = { content: '{streamer} is live', title: '', description: '', color: '#9146ff' }
const twitchAlert = { platform: 'twitch', source: 'Prism_Streams', channelId: logChannel, template, uploads: false, broadcasterId: '123456' }
const youtubeAlert = { platform: 'youtube', source: 'UC' + 'a'.repeat(22), channelId: logChannel, template, uploads: true, broadcasterId: null }
const tiktokAlert = { platform: 'tiktok', source: '1234567', channelId: logChannel, template, uploads: false, broadcasterId: null }

test('live alert accounts are checked one by one, appear once and stay within each platform limit', () => {
  const alerts = parseLiveAlertsBackup([twitchAlert, youtubeAlert, tiktokAlert])!
  assert.equal(alerts[0]!.source, 'prism_streams', 'Twitch logins are stored lower case')
  assert.equal(parseLiveAlertsBackup([twitchAlert, { ...twitchAlert, source: 'prism_streams' }]), null, 'an account appears once')
  assert.equal(parseLiveAlertsBackup([twitchAlert, { ...twitchAlert, source: 'other' }]), null, 'a broadcaster appears once')
  assert.equal(parseLiveAlertsBackup([{ ...twitchAlert, broadcasterId: null }]), null)
  assert.equal(parseLiveAlertsBackup([{ ...tiktokAlert, uploads: true }]), null, 'only YouTube has upload alerts')
  assert.equal(parseLiveAlertsBackup([{ ...youtubeAlert, source: 'not-a-channel' }]), null)
  assert.equal(parseLiveAlertsBackup([{ ...youtubeAlert, enabled: true }]), null, 'no extra keys, and no on/off state travels')
  assert.equal(parseLiveAlertsBackup([{ ...youtubeAlert, template: { ...template, content: '' } }]), null)
  assert.equal(parseLiveAlertsBackup(Array.from({ length: 6 }, (_, index) => ({ ...tiktokAlert, source: 'user' + index }))), null, 'five accounts per platform')
  assert.equal(parseLiveAlertsBackup([]), null)

  const backup = buildBackup(guildId, {}, new Date(0), [], [twitchAlert, { ...youtubeAlert, source: 'broken' }])
  assert.deepEqual(backup.modules, { liveAlerts: [{ ...twitchAlert, source: 'prism_streams' }] }, 'a broken account is left out of the file')
  const file = (liveAlerts: unknown) => ({ format: 'prism-settings', version: 1, exportedAt: '', guildId: '1960000000000000099', modules: { liveAlerts } })
  assert.deepEqual(Object.keys(planRestore(file([tiktokAlert]), guildId, new Set([logChannel]))!.apply), ['liveAlerts'],
    'a TikTok name or Twitch ID made of digits is not mistaken for a missing Discord channel')
  assert.deepEqual(planRestore(file([tiktokAlert]), guildId, new Set())!.skipped.map(item => item.module), ['liveAlerts'], 'a missing channel skips it')
})

test('restore adds live alert accounts paused, keeps existing accounts and is safe to repeat', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: String(p.MANAGE_GUILD) }])
    if (path === `/guilds/${guildId}/roles`) return Response.json([{ id: guildId, name: '@everyone' }])
    if (path === `/guilds/${guildId}/channels`) return Response.json([{ id: logChannel, name: 'logs' }])
    if (path.startsWith(`/applications/${botId}/guilds/${guildId}/commands`)) return init?.method ? Response.json({ id: '1960000000000000050' }) : Response.json([])
    throw new Error('No Twitch, YouTube or other request is expected: ' + url)
  })
  await sql`delete from prism_notifications.twitch_rules where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  // This server already follows the same YouTube channel, switched on and posting elsewhere: the restore must not touch it.
  const otherChannel = '1960000000000000012'
  await sql`insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template, uploads)
    values (${guildId}, 'youtube', ${youtubeAlert.source}, ${otherChannel}, true, ${sql.json(template)}, false)`
  // TikTok is already at its limit of five.
  for (let index = 0; index < 5; index++) await sql`insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template)
    values (${guildId}, 'tiktok', ${'full' + index}, ${logChannel}, false, ${sql.json(template)})`

  const file = { format: 'prism-settings', version: 1, exportedAt: '', guildId: '1960000000000000099', modules: { liveAlerts: [twitchAlert, youtubeAlert, tiktokAlert] } }
  const restore = (session: string) => restoreSettings(new NextRequest(origin + '/api/dashboard/backup', {
    method: 'POST', body: JSON.stringify({ guildId, changes: file }), headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie(session) } }))
  const first = await restore('l1')
  assert.equal(first.status, 200)
  const body = await first.json()
  assert.deepEqual(body.restored, ['liveAlerts'])
  assert.deepEqual(body.liveAlerts, { added: 1, notAdded: 2 })
  assert.match(body.notice, /1 account added, paused/)
  const [twitch] = await sql`select twitch_login, broadcaster_id, channel_id, enabled, subscription_id, template from prism_notifications.twitch_rules where guild_id = ${guildId}`
  assert.deepEqual({ ...twitch }, { twitch_login: 'prism_streams', broadcaster_id: '123456', channel_id: logChannel, enabled: false, subscription_id: null, template })
  const [youtube] = await sql`select channel_id, enabled, uploads from prism_notifications.external_rules where guild_id = ${guildId} and platform = 'youtube'`
  assert.deepEqual({ ...youtube }, { channel_id: otherChannel, enabled: true, uploads: false }, 'the existing account is left as it was')
  const [tiktok] = await sql<{ count: number }[]>`select count(*)::int as count from prism_notifications.external_rules where guild_id = ${guildId} and platform = 'tiktok'`
  assert.equal(tiktok!.count, 5, 'the platform limit holds')

  const again = await (await restore('l2')).json()
  assert.deepEqual(again.liveAlerts, { added: 0, notAdded: 3 }, 'restoring the same file twice adds nothing')

  const exported = await exportSettings(new NextRequest(origin + '/api/dashboard/backup?guildId=' + guildId, { headers: { Cookie: cookie('l3') } }))
  const alerts = (await exported.json()).modules.liveAlerts as { platform: string; source: string }[]
  assert.equal(alerts.length, 7, 'every account is exported, on or off')
  assert.ok(alerts.every(alert => !('enabled' in alert) && !('subscriptionId' in alert)), 'no on/off state or subscription travels in the file')
  await sql`delete from prism_notifications.twitch_rules where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
})
