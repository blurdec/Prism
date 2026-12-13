import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import postgres from 'postgres'
import { POST as sendTest } from '../app/api/notifications/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { permissionBits as p } from '../lib/discord/permissions'
import { labelTestPayload } from '../lib/notifications/test-alert'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with the prism_notifications migrations to run the database test.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const botId = '1950000000000000001'
const guildId = '1950000000000000002'
const viewerId = '1950000000000000003'
const channelId = '1950000000000000010'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'e5'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
const url = (source: string) => origin + '/api/notifications?' + new URLSearchParams({ guildId, platform: 'tiktok', source, channelId })
const post = (source: string, token: string | null, from = origin) => sendTest(new NextRequest(url(source), {
  method: 'POST', headers: { Origin: from, ...(token && { Cookie: cookie(token) }) },
}))

test('the test label goes in front of the text, or alone above an embed-only alert', () => {
  assert.equal(labelTestPayload({ content: 'Live now' }).content, '[TEST] Live now')
  assert.equal(labelTestPayload({ content: 'x'.repeat(2_000) }).content!.length, 2_000)
  assert.equal(labelTestPayload({ content: '', embeds: [{ title: 'Live' }] }).content, '[TEST]')
})

test('sending a test needs the same origin and a session, before any database or Discord call', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request') })
  assert.equal((await post('prism.live', null)).status, 401)
  assert.equal((await post('prism.live', 'x', 'https://example.test')).status, 403)
  assert.equal((await sendTest(new NextRequest(origin + '/api/notifications?guildId=' + guildId, { method: 'POST', headers: { Origin: origin, Cookie: cookie('y') } }))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('a saved alert is posted once, labelled, to its own channel', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  await sql`insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template)
    values (${guildId}, 'tiktok', 'prism.live', ${channelId}, false, ${sql.json({ content: '{streamer} is live', title: '{title}', description: '{url}', color: '#a78bfa' })})`

  const now = Date.now()
  t.mock.method(Date, 'now', () => now) // both clicks land in the same minute
  const posts: { path: string; body: Record<string, unknown> }[] = []
  const everyone = String(p.VIEW_CHANNEL | p.SEND_MESSAGES | p.EMBED_LINKS)
  t.mock.method(globalThis, 'fetch', async (input: string, init?: RequestInit) => {
    const path = new URL(input).pathname.replace('/api/v10', '')
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: String(p.MANAGE_GUILD) }])
    if (init?.method === 'POST') {
      posts.push({ path, body: JSON.parse(String(init.body)) })
      return Response.json({ id: '1950000000000000099' })
    }
    if (path === '/channels/' + channelId) return Response.json({ id: channelId, guild_id: guildId, type: 0, name: 'alerts', permission_overwrites: [] })
    if (path === '/guilds/' + guildId) return Response.json({ id: guildId, owner_id: viewerId })
    if (path === '/guilds/' + guildId + '/roles') return Response.json([{ id: guildId, name: '@everyone', position: 0, permissions: everyone, managed: false }])
    if (path.includes('/members/')) return Response.json({ roles: [] })
    return new Response(null, { status: 404 })
  })

  assert.equal((await post('someone.else', 't1')).status, 404, 'an account that was never saved cannot be tested')
  assert.equal(posts.length, 0)

  const stale = new NextRequest(url('prism.live').replace(channelId, viewerId), { method: 'POST', headers: { Origin: origin, Cookie: cookie('stale') } })
  assert.equal((await sendTest(stale)).status, 400)
  assert.equal(posts.length, 0)
  const response = await post('prism.live', 't2')
  assert.equal(response.status, 200)
  assert.equal(posts.length, 1)
  assert.equal(posts[0]!.path, `/channels/${channelId}/messages`)
  assert.equal(posts[0]!.body.content, '[TEST] prism.live is live')
  assert.deepEqual(posts[0]!.body.allowed_mentions, { parse: [] })
  assert.equal(posts[0]!.body.enforce_nonce, true)

  await post('prism.live', 't3')
  assert.equal(posts[1]!.body.nonce, posts[0]!.body.nonce, 'a second click within the minute reuses the nonce, so Discord keeps one message')
})
