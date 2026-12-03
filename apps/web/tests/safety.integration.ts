import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as readSafety, PATCH as saveSafety } from '../app/api/dashboard/safety/route'
import { GET as readCases, POST as warn } from '../app/api/dashboard/cases/route'
import { POST as relay } from '../app/api/webhooks/member-events/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { defaultSafety } from '../lib/safety/settings'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1100000000000000001'
const guildId = '1100000000000000002'
const viewerId = '1100000000000000003'
const relayToken = 'test-relay-token'.repeat(3)
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
  // Unreachable on purpose: these tests cover every path that must stop before the database.
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@127.0.0.1:1/fixture',
  PRISM_MEMBER_EVENTS_TOKEN: relayToken,
})
const auth = discordOAuthConfig()!
const cookie = (token = 'fixture') => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })

function write(path: string, method: string, changes: unknown, options: { origin?: string; cookie?: string | null } = {}) {
  const headers = new Headers({ 'Content-Type': 'application/json', Origin: options.origin ?? origin })
  if (options.cookie !== null) headers.set('Cookie', options.cookie ?? cookie())
  return new NextRequest(origin + path, { method, headers, body: JSON.stringify({ guildId, changes }) })
}

function read(path: string, withCookie = true) {
  return new NextRequest(origin + path, { headers: withCookie ? { Cookie: cookie() } : {} })
}

function identity(url: string, permissions: string) {
  const path = new URL(url).pathname.replace('/api/v10', '')
  if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
  if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions }])
  return null
}

const validLogs = { module: 'serverLogs', settings: defaultSafety().serverLogs }

test('safety settings require a session, same origin, valid input, and Manage Server', async t => {
  assert.equal((await readSafety(read('/api/dashboard/safety?guildId=' + guildId, false))).status, 401)
  assert.equal((await saveSafety(write('/api/dashboard/safety', 'PATCH', validLogs, { origin: 'https://example.test' }))).status, 403)
  assert.equal((await saveSafety(write('/api/dashboard/safety', 'PATCH', validLogs, { cookie: null }))).status, 401)
  const fetchMock = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const response = identity(url, '0')
    assert.ok(response, 'No bot or database request may run for a member without Manage Server')
    return response
  })
  assert.equal((await saveSafety(write('/api/dashboard/safety', 'PATCH', { module: 'serverLogs', settings: { ...validLogs.settings, retentionDays: 0 } }, { cookie: cookie('bad-input') }))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0, 'invalid settings are rejected before Discord')
  assert.equal((await saveSafety(write('/api/dashboard/safety', 'PATCH', validLogs, { cookie: cookie('member') }))).status, 403)
  assert.equal((await readSafety(new NextRequest(origin + '/api/dashboard/safety?guildId=' + guildId, { headers: { Cookie: cookie('member-read') } }))).status, 403)
  assert.equal((await saveSafety(write('/api/dashboard/safety', 'PATCH', { module: 'lockdown', enabled: true, minutes: 5 }, { cookie: cookie('short') }))).status, 400)
})

test('auto roles above Prism are refused with a clear message and nothing is saved', async t => {
  const roles = [
    { id: guildId, name: '@everyone', position: 0, managed: false, permissions: '0' },
    { id: '1100000000000000010', name: 'Prism', position: 2, managed: true, permissions: String(1n << 28n), tags: { bot_id: botId } },
    { id: '1100000000000000011', name: 'Staff', position: 5, managed: false, permissions: '0' },
  ]
  const calls: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const id = identity(url, '32')
    if (id) return id
    const path = new URL(url).pathname.replace('/api/v10', '')
    calls.push((init?.method ?? 'GET') + ' ' + path)
    if (path === '/guilds/' + guildId) return Response.json({ owner_id: viewerId })
    if (path === '/guilds/' + guildId + '/roles') return Response.json(roles)
    if (path.endsWith('/members/' + botId)) return Response.json({ roles: ['1100000000000000010'] })
    if (path.endsWith('/members/' + viewerId)) return Response.json({ roles: [] })
    return new Response(null, { status: 404 })
  })
  const response = await saveSafety(write('/api/dashboard/safety', 'PATCH', {
    module: 'joinRoles', settings: { enabled: true, roleIds: ['1100000000000000011'], delayMinutes: 0, includeBots: false, holdFlagged: true },
  }, { cookie: cookie('owner') }))
  assert.equal(response.status, 403)
  assert.match((await response.json()).error, /Staff is not below Prism/)
  assert.ok(calls.every(call => call.startsWith('GET ')), 'no Discord writes')
})

test('cases require a session and valid filters, and warnings need Timeout Members', async t => {
  assert.equal((await readCases(read('/api/dashboard/cases?guildId=' + guildId, false))).status, 401)
  assert.equal((await readCases(read('/api/dashboard/cases?guildId=' + guildId + '&type=delete'))).status, 400)
  assert.equal((await warn(write('/api/dashboard/cases', 'POST', { userId: viewerId, reason: '', notify: false }))).status, 400)
  assert.equal((await warn(write('/api/dashboard/cases', 'POST', { userId: viewerId, reason: 'x', notify: false }, { origin: 'https://example.test' }))).status, 403)
  const target = '1100000000000000020'
  const writes: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const id = identity(url, '32')
    if (id) return id
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (init?.method && init.method !== 'GET') writes.push(path)
    if (path === '/guilds/' + guildId) return Response.json({ owner_id: '1100000000000000099' })
    if (path === '/guilds/' + guildId + '/roles') return Response.json([{ id: guildId, name: '@everyone', position: 0, managed: false, permissions: String(1n << 5n) }])
    if (path.includes('/members/')) return Response.json({ roles: [] })
    return new Response(null, { status: 404 })
  })
  const response = await warn(write('/api/dashboard/cases', 'POST', { userId: target, reason: 'Spam', notify: true }, { cookie: cookie('manager') }))
  assert.equal(response.status, 403)
  assert.match((await response.json()).error, /Timeout Members/)
  assert.deepEqual(writes, [], 'no DM is sent when the moderator lacks permission')
})

test('the relay validates new event kinds and still rejects bad tokens first', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request') })
  const post = (changes: unknown, secret = relayToken) => relay(new Request(origin + '/api/webhooks/member-events', {
    method: 'POST', headers: { Authorization: 'Bearer ' + secret }, body: JSON.stringify({ guildId, changes }),
  }))
  assert.equal((await post({ kind: 'message-delete', id: 'd:1' }, 'wrong')).status, 401)
  assert.equal((await post({ kind: 'message-delete', id: 'd:1' })).status, 400)
  assert.equal((await post({ kind: 'autorole', id: 'a:1', userId: 'nope' })).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
  // A valid event with an unreachable database answers 502 so the worker retries once, without contacting Discord.
  const response = await post({ kind: 'channel', id: 'c:1', action: 'create', channelId: '1100000000000000030', name: 'general', type: 0, parentId: null, server: 'Test' })
  assert.equal(response.status, 502)
  assert.equal(fetchMock.mock.callCount(), 0)
})
