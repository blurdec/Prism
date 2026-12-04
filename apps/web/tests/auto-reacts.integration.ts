import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/auto-reacts/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1400000000000000001'
const channelId = '1400000000000000002'
const viewerId = '1400000000000000003'
const botRoleId = '1400000000000000004'
const botId = '1400000000000000005'

test('Auto Reacts settings check the session, request origin and channel permissions before writing', async t => {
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

  const url = origin + '/api/dashboard/auto-reacts?guildId=' + guildId
  const auth = discordOAuthConfig()!
  const cookie = cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: 'viewer', expiresAt: nowSeconds() + 60 })
  let botPermissions = 66_560n // View Channel and Read Message History
  const fetchMock = t.mock.method(globalThis, 'fetch', async (input: string) => {
    const path = new URL(input).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: '32' }])
    if (path === '/guilds/' + guildId) return Response.json({ owner_id: viewerId })
    if (path === `/guilds/${guildId}/roles`) return Response.json([{ id: guildId, permissions: '0' }, { id: botRoleId, permissions: String(botPermissions) }])
    if (path === `/guilds/${guildId}/members/${viewerId}`) return Response.json({ roles: [] })
    if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: [botRoleId] })
    if (path === `/guilds/${guildId}/channels`) return Response.json([{ id: channelId, name: 'Test channel', type: 0, permission_overwrites: [] }])
    if (path === `/guilds/${guildId}/emojis/${channelId}`) return new Response(null, { status: 404 })
    throw new Error('Unexpected Discord request')
  })
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await POST(new NextRequest(url, { method: 'POST', headers: { Origin: 'https://other.invalid' } }))).status, 403)
  assert.equal(fetchMock.mock.callCount(), 0)

  const post = (reaction: string) => POST(new NextRequest(url, {
    method: 'POST', headers: { Cookie: cookie, Origin: origin, 'content-type': 'application/json' },
    body: JSON.stringify({ guildId, changes: { channelId, reaction } }),
  }))
  const denied = await post('U+2705')
  assert.equal(denied.status, 403)
  assert.match((await denied.json()).error, /Add Reactions/)
  botPermissions |= 64n
  const missingEmoji = await post('missing:' + channelId)
  assert.equal(missingEmoji.status, 400)
  assert.match((await missingEmoji.json()).error, /from this server/)
})
