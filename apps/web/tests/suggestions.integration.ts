import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/suggestions/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1400000000000000002'
const channelId = '1400000000000000004'
const viewerId = '1400000000000000003'
const endpoint = origin + '/api/dashboard/suggestions'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1400000000000000001', DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot', DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'b2'.repeat(32), SUPABASE_DATABASE_URL: 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const config = discordOAuthConfig()!

function write(changes: unknown, requestOrigin = origin) {
  const cookie = cookieName(config, 'session') + '=' + seal(config, 'session', { accessToken: 'fixture-token', expiresAt: nowSeconds() + 600 })
  return new NextRequest(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: cookie },
    body: JSON.stringify({ guildId, changes }) })
}

test('suggestion administration rejects anonymous requests, invalid decisions, and cross-origin writes', async t => {
  const fetch = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected fetch') })
  assert.equal((await GET(new NextRequest(endpoint + '?guildId=' + guildId))).status, 401)
  assert.equal((await POST(write({ action: 'publish', channelId }, 'https://bad.example'))).status, 403)
  assert.equal((await POST(write({ action: 'review', id: channelId, status: 'pending', note: '' }))).status, 400)
  assert.equal(fetch.mock.callCount(), 0)
})

test('an ordinary member cannot publish a panel or review a suggestion', async t => {
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: '0' }])
    throw new Error('Unexpected Discord route: ' + path)
  })
  assert.equal((await POST(write({ action: 'publish', channelId }))).status, 403)
  assert.equal((await POST(write({ action: 'review', id: channelId, status: 'accepted', note: '' }))).status, 403)
})
