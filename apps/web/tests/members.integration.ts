import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET } from '../app/api/dashboard/members/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { forgetDiscordIdentity } from '../lib/dashboard/discord'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const origin = 'https://prism-bot-community.vercel.app'
const guild = '1400000000000000021'
const viewerId = '1400000000000000022'
const botId = '1400000000000000023'
const alice = '1400000000000000024'
const avatarHash = 'a'.repeat(32)

test('member search needs Manage Server, checks its input, and returns only names, usernames and avatars', async t => {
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
  const auth = discordOAuthConfig()!
  const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
  const search = (query: Record<string, string>, token = 'admin') =>
    GET(new NextRequest(origin + '/api/dashboard/members?' + new URLSearchParams({ guildId: guild, ...query }), { headers: { Cookie: cookie(token) } }))

  const calls: string[] = []
  let discord: (path: string) => Response = () => Response.json([])
  t.mock.method(globalThis, 'fetch', async (input: string, init?: RequestInit) => {
    const url = new URL(input)
    const path = url.pathname.replace('/api/v10', '')
    const bearer = new Headers(init?.headers).get('authorization') ?? ''
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guild, name: 'test', permissions: bearer === 'Bearer admin' ? '32' : '0' }])
    calls.push(path + url.search)
    return discord(path)
  })
  t.after(() => ['admin', 'member'].forEach(forgetDiscordIdentity))

  assert.equal((await GET(new NextRequest(origin + '/api/dashboard/members?guildId=' + guild + '&query=al'))).status, 401)
  assert.equal((await search({ query: '' })).status, 400)
  assert.equal((await search({ query: 'x'.repeat(33) })).status, 400)
  assert.equal((await search({ query: 'al', module: 'antiNuke' })).status, 400, 'only Prism Manager modules can widen access')
  assert.equal((await search({ query: 'al' }, 'member')).status, 403, 'a member without Manage Server cannot search')
  assert.equal(calls.length, 0, 'nothing is asked of Discord before the input and the viewer are checked')

  discord = () => Response.json([
    { user: { id: alice, username: 'alice', global_name: 'Alice A', avatar: avatarHash }, nick: 'Captain Alice', roles: ['1'], joined_at: 'x' },
    { user: { id: botId, username: 'prism', global_name: null, avatar: null, bot: true }, nick: null },
    { user: { id: 'not-an-id', username: 'broken' } },
    { nick: 'no user' },
  ])
  let response = await search({ query: ' Al ' })
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await response.json(), { members: [
    { id: alice, name: 'Captain Alice', username: 'alice', avatarUrl: `https://cdn.discordapp.com/avatars/${alice}/${avatarHash}.webp?size=64`, bot: false },
    { id: botId, name: 'prism', username: 'prism', avatarUrl: null, bot: true },
  ] }, 'nickname first, roles and join dates are not passed on, malformed members are dropped')
  assert.equal(calls.at(-1), `/guilds/${guild}/members/search?query=Al&limit=10`)

  discord = path => path === `/guilds/${guild}/members/${alice}` ? Response.json({ user: { id: alice, username: 'alice' }, nick: null }) : new Response(null, { status: 404 })
  response = await search({ query: `<@${alice}>` })
  assert.deepEqual(await response.json(), { members: [{ id: alice, name: 'alice', username: 'alice', avatarUrl: null, bot: false }] }, 'a pasted mention is looked up by ID')
  response = await search({ query: '1400000000000000099' })
  assert.deepEqual(await response.json(), { members: [] }, 'an ID that is not in the server finds nobody')

  discord = () => new Response('{}', { status: 429, headers: { 'Retry-After': '7' } })
  response = await search({ query: 'bob' })
  assert.equal(response.status, 429)
  assert.equal(response.headers.get('retry-after'), '7')
  discord = () => new Response('{}', { status: 500 })
  assert.equal((await search({ query: 'bob' })).status, 502)
})
