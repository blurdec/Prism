import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/honeypot/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const guild = '1400000000000000011'
const viewerId = '1400000000000000012'
const botId = '1400000000000000013'
const watched = '1400000000000000014'
const otherPublic = '1400000000000000015'

test('honeypot settings reject unauthenticated writes, foreign origins, and public alert channels', async t => {
  const env = {
    DISCORD_APPLICATION_ID: botId, DISCORD_CLIENT_SECRET: 'fixture', DISCORD_BOT_TOKEN: 'fixture',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DASHBOARD_SESSION_SECRET: 'de'.repeat(32),
    SUPABASE_DATABASE_URL: 'postgresql://postgres:fixture@127.0.0.1:5432/postgres',
  }
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
  const url = origin + '/api/dashboard/honeypot?guildId=' + guild
  const auth = discordOAuthConfig()!
  const cookie = cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: 'fixture', expiresAt: nowSeconds() + 600 })
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: 'https://other.invalid' } }))).status, 403)
  function write(alertChannelId: string) {
    return new NextRequest(url, { method: 'POST', headers: { Origin: origin, Cookie: cookie, 'Content-Type': 'application/json' },
      body: JSON.stringify({ guildId: guild, changes: { enabled: true, watchChannelId: watched, alertChannelId } }) })
  }
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const path = new URL(input).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guild, name: 'test', permissions: '32' }])
    if (path === '/guilds/' + guild) return Response.json({ owner_id: viewerId })
    if (path === '/guilds/' + guild + '/roles') return Response.json([{ id: guild, permissions: '3072' }])
    if (path === '/guilds/' + guild + '/members/' + viewerId || path === '/guilds/' + guild + '/members/' + botId) return Response.json({ roles: [] })
    if (path === '/guilds/' + guild + '/channels') return Response.json([watched, otherPublic].map(id => ({ id, type: 0, name: 'public', permission_overwrites: [] })))
    throw new Error('Unexpected outbound request: ' + path)
  })
  assert.equal((await POST(write(watched))).status, 400)
  assert.equal((await POST(write(otherPublic))).status, 403)
})
