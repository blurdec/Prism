import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET as readFaq, POST as publishFaq } from '../app/api/dashboard/faq/route'
import { GET as readTracking, PATCH as updateTracking } from '../app/api/dashboard/invite-tracking/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1400000000000000001'
const guildId = '1400000000000000002'
const viewerId = '1400000000000000003'

Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'b2'.repeat(32),
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const session = discordOAuthConfig()!

function write(path: string, method: string, changes: unknown, requestOrigin = origin) {
  const cookie = cookieName(session, 'session') + '=' + seal(session, 'session', { accessToken: 'fixture-token', expiresAt: nowSeconds() + 600 })
  return new NextRequest(origin + path, {
    method, body: JSON.stringify({ guildId, changes }),
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: cookie },
  })
}

test('FAQ and invite tracking reject unauthenticated reads or invalid writes without Discord requests', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected fetch') })
  assert.equal((await readFaq(new NextRequest(origin + '/api/dashboard/faq?guildId=' + guildId))).status, 401)
  assert.equal((await readTracking(new NextRequest(origin + '/api/dashboard/invite-tracking?guildId=' + guildId))).status, 401)
  assert.equal((await publishFaq(write('/api/dashboard/faq', 'POST', { channelId: guildId, entries: [] }))).status, 400)
  assert.equal((await updateTracking(write('/api/dashboard/invite-tracking', 'PATCH', { enabled: 1 }))).status, 400)
  assert.equal((await updateTracking(write('/api/dashboard/invite-tracking', 'PATCH', { enabled: true }, 'https://bad.example'))).status, 403)
  assert.equal(fetch.mock.callCount(), 0)
})

test('enabling invite tracking requires Manage Server on Prism', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: '32' }])
    if (path === '/guilds/' + guildId) return Response.json({ id: guildId, owner_id: viewerId })
    if (path === '/guilds/' + guildId + '/roles') return Response.json([{ id: guildId, name: '@everyone', permissions: '0', position: 0, managed: false }])
    if (path.startsWith('/guilds/' + guildId + '/members/')) return Response.json({ roles: [] })
    throw new Error('Unexpected fetch: ' + path)
  })
  const response = await updateTracking(write('/api/dashboard/invite-tracking', 'PATCH', { enabled: true }))
  assert.equal(response.status, 403)
  assert.match((await response.json()).error, /Manage Server/)
  assert.ok(fetch.mock.callCount() >= 4)
})
