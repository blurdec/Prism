import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import postgres from 'postgres'
import { POST as warn } from '../app/api/dashboard/cases/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { permissionBits as p } from '../lib/discord/permissions'
import { defaultSafety } from '../lib/safety/settings'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with prism.guilds and prism.audit_logs to run these tests.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const botId = '1900000000000000001'
const guildId = '1900000000000000002'
const viewerId = '1900000000000000003'
const modRole = '1900000000000000004'
const prismRole = '1900000000000000005'
const target = '1900000000000000020'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'd4'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
const post = (reason: string, token: string) => warn(new NextRequest(origin + '/api/dashboard/cases', {
  method: 'POST', body: JSON.stringify({ guildId, changes: { userId: target, reason, notify: false } }),
  headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie(token) },
}))

function fakeDiscord(modPermissions: bigint) {
  const writes: { method: string; path: string; reason: string | null }[] = []
  const roles = [
    { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
    { id: modRole, name: 'Mod', position: 3, permissions: String(modPermissions), managed: false },
    { id: prismRole, name: 'Prism', position: 5, permissions: String(p.MODERATE_MEMBERS | p.KICK_MEMBERS | p.BAN_MEMBERS), managed: true },
  ]
  const handler = async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const method = init?.method ?? 'GET'
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: String(p.MANAGE_GUILD) }])
    if (method !== 'GET') {
      const reason = new Headers(init?.headers).get('X-Audit-Log-Reason')
      writes.push({ method, path, reason: reason && decodeURIComponent(reason) })
      return new Response(null, { status: 204 })
    }
    if (path === '/guilds/' + guildId) return Response.json({ id: guildId, owner_id: '1900000000000000099' })
    if (path === '/guilds/' + guildId + '/roles') return Response.json(roles)
    if (path.endsWith('/members/' + viewerId)) return Response.json({ roles: [modRole], user: { id: viewerId } })
    if (path.endsWith('/members/' + botId)) return Response.json({ roles: [prismRole], user: { id: botId } })
    if (path.endsWith('/members/' + target)) return Response.json({ roles: [], user: { id: target } })
    return new Response(null, { status: 404 })
  }
  return { writes, handler }
}

test('the third warning in the window kicks the member once, with an audit reason and a case', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.audit_logs where guild_id = ${guildId}`
  const rule = { ...defaultSafety().warnEscalation, enabled: true, warnings: 3, windowDays: 30, action: 'kick' as const }
  await sql`insert into prism.guilds (guild_id, name, settings_json) values (${guildId}, 'Test', ${sql.json({ warnEscalation: rule })})
    on conflict (guild_id) do update set settings_json = excluded.settings_json`

  const discord = fakeDiscord(p.MODERATE_MEMBERS | p.KICK_MEMBERS)
  t.mock.method(globalThis, 'fetch', discord.handler)
  const firstResponse = await post('Spam one', 'e1')
  const first = await firstResponse.json()
  assert.equal(firstResponse.status, 201, JSON.stringify(first))
  const second = await (await post('Spam two', 'e2')).json()
  assert.equal(first.escalation, null)
  assert.equal(second.escalation, null)
  assert.equal(discord.writes.length, 0, 'no punishment before the third warning')

  const third = await post('Spam three', 'e3')
  assert.equal(third.status, 201)
  const body = await third.json()
  assert.equal(body.escalation.applied, true)
  assert.equal(body.escalation.action, 'kick')
  assert.equal(discord.writes.length, 1)
  assert.equal(discord.writes[0]!.method, 'DELETE')
  assert.equal(discord.writes[0]!.path, `/guilds/${guildId}/members/${target}`)
  assert.match(discord.writes[0]!.reason ?? '', /Automatic: 3 warnings in 30 days/)

  const cases = await sql<{ event_type: string; source: string }[]>`
    select event_type, details->>'source' as source from prism.audit_logs where guild_id = ${guildId} order by id`
  assert.deepEqual(cases.map(row => row.event_type), ['moderation.warn', 'moderation.warn', 'moderation.warn', 'moderation.kick'])
  assert.equal(cases[3]!.source, 'escalation')

  const fourth = await (await post('Spam four', 'e4')).json()
  assert.equal(fourth.escalation, null, 'the punishment runs once, at the exact count')
  assert.equal(discord.writes.length, 1)
})

test('automatic punishment never exceeds the moderator’s own permissions', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.audit_logs where guild_id = ${guildId}`
  const rule = { ...defaultSafety().warnEscalation, enabled: true, warnings: 2, windowDays: 7, action: 'ban' as const }
  await sql`update prism.guilds set settings_json = ${sql.json({ warnEscalation: rule })} where guild_id = ${guildId}`

  const discord = fakeDiscord(p.MODERATE_MEMBERS) // can warn, cannot ban
  t.mock.method(globalThis, 'fetch', discord.handler)
  await post('First', 'f1')
  const body = await (await post('Second', 'f2')).json()
  assert.equal(body.escalation.applied, false)
  assert.match(body.escalation.problem, /relevant moderation permission/)
  assert.deepEqual(discord.writes, [], 'nothing is written to Discord')
  const [row] = await sql<{ count: number }[]>`select count(*)::int from prism.audit_logs where guild_id = ${guildId} and event_type = 'moderation.ban'`
  assert.equal(row!.count, 0)
})
