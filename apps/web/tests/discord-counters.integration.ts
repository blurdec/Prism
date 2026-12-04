import assert from 'node:assert/strict'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/discord-counters/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1400000000000000001'
const channelId = '1400000000000000002'
const viewerId = '1400000000000000003'
const botId = '1400000000000000004'
const botRole = '1400000000000000005'
const rule = { channelId, enabled: true, metric: 'roles', prefix: 'roles' }

test('Discord counters require a session, valid input and Manage Channels on the target', async t => {
  const env = {
    DISCORD_APPLICATION_ID: botId, DISCORD_BOT_TOKEN: 'fixture', DISCORD_CLIENT_SECRET: 'fixture',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DASHBOARD_SESSION_SECRET: 'de'.repeat(32),
    SUPABASE_DATABASE_URL: 'postgresql://postgres:fixture@127.0.0.1:1/postgres',
  }
  for (const [key, value] of Object.entries(env)) {
    const previous = process.env[key]
    process.env[key] = value
    t.after(() => { if (previous === undefined) delete process.env[key]; else process.env[key] = previous })
  }
  const config = discordOAuthConfig()!
  const session = cookieName(config, 'session') + '=' + seal(config, 'session', { accessToken: 'counters', expiresAt: nowSeconds() + 600 })
  const url = origin + '/api/dashboard/discord-counters?guildId=' + guildId
  const write = (changes: unknown, requestOrigin = origin) => new NextRequest(url, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: session },
    body: JSON.stringify({ guildId, changes }),
  })

  const fetch = t.mock.method(globalThis, 'fetch', async (url: string) => {
    switch (new URL(url).pathname) {
      case '/api/v10/users/@me': return Response.json({ id: viewerId, username: 'fixture' })
      case '/api/v10/users/@me/guilds': return Response.json([{ id: guildId, name: 'Fixture', permissions: '32' }])
      case '/api/v10/guilds/' + guildId: return Response.json({ id: guildId, owner_id: viewerId })
      case '/api/v10/guilds/' + guildId + '/members/' + botId: return Response.json({ roles: [botRole] })
      case '/api/v10/guilds/' + guildId + '/members/' + viewerId: return Response.json({ roles: [] })
      case '/api/v10/guilds/' + guildId + '/roles': return Response.json([{ id: botRole, permissions: '1040' }])
      case '/api/v10/guilds/' + guildId + '/channels': return Response.json([{
        id: channelId, name: 'Voice channel', guild_id: guildId, type: 2,
        permission_overwrites: [{ id: botId, type: 1, allow: '0', deny: '16' }],
      }])
      default: throw new Error('Unexpected fetch ' + url)
    }
  })

  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await POST(write(rule, 'https://other.invalid'))).status, 403)
  assert.equal((await POST(write({ ...rule, prefix: '@everyone' }))).status, 400)
  assert.equal(fetch.mock.callCount(), 0)

  const denied = await POST(write(rule))
  assert.equal(denied.status, 403)
  assert.match((await denied.json()).error, /that you and Prism can view and manage/)
})
