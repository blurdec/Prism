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

const logs = { ...defaultSafety().serverLogs, channelId: logChannel, events: { messages: true, members: false, roles: false, channels: false } }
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
