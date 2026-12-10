import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import postgres from 'postgres'
import { GET as readCases } from '../app/api/dashboard/cases/route'
import { POST as changeResource } from '../app/api/dashboard/resources/route'
import type { InteractionContext } from '../lib/community/runtime'
import { dashboardConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { permissionBits as p } from '../lib/discord/permissions'
import { handleModCommand } from '../lib/safety/mod-commands-server'

const databaseUrl = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const bot = { discordBotId: '1940000000000000001', discordBotToken: 'fixture-bot' }
const guildId = '1940000000000000002'
const actorId = '1940000000000000003'
const targetId = '1940000000000000004'
const bannedId = '1940000000000000005'
const otherGuildId = '1940000000000000006'
const ownerId = '1940000000000000007'
const actorRole = '1940000000000000008'
const botRole = '1940000000000000009'
const targetRole = '1940000000000000010'
const channelId = '1940000000000000011'
const member = { userId: actorId, name: 'Moderator', roles: [actorRole], permissions: p.MODERATE_MEMBERS, bot: false }
const ctx: InteractionContext = { guildId, guildName: 'Cases Fixture', channelId, messageId: null, member, locale: 'en' }
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: bot.discordBotId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: bot.discordBotToken,
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'd4'.repeat(32),
  SUPABASE_DATABASE_URL: databaseUrl ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const config = dashboardConfig()!
const slash = (options: unknown[]) => ({ locale: 'en-US', data: { options } })
const opt = (name: string, value: string) => ({ type: 3, name, value })
const subcommand = (name: string, options: unknown[] = []) => slash([{ type: 1, name, options }])
const cookie = cookieName(config, 'session') + '=' + seal(config, 'session', { accessToken: 'cases-test', expiresAt: nowSeconds() + 600 })

test('Discord overrides cannot give an ordinary member access to private case reasons', async t => {
  const request = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected Discord request') })
  const response = await handleModCommand(config, bot, { ...ctx, member: { ...member, permissions: 0n } }, 'case', subcommand('view', [opt('id', '1')]))
  assert.match(response, /Timeout Members permission/)
  assert.equal(request.mock.callCount(), 0)
})

test('unban uses the Discord ban and case log, untimeout checks hierarchy, and both histories see the same cases', { skip: !databaseUrl }, async t => {
  const sql = postgres(databaseUrl!, { max: 1 })
  t.after(async () => {
    await sql`delete from prism.audit_logs where guild_id in (${guildId}, ${otherGuildId})`
    await sql`delete from prism.guilds where guild_id in (${guildId}, ${otherGuildId})`
    await sql.end()
  })
  await sql`delete from prism.audit_logs where guild_id in (${guildId}, ${otherGuildId})`
  const settings = sql.json({ modCommands: { enabled: true } })
  await sql`insert into prism.guilds (guild_id, name, settings_json) values (${guildId}, 'Cases', ${settings}), (${otherGuildId}, 'Other', ${settings})
    on conflict (guild_id) do update set settings_json = excluded.settings_json`
  const [privateCase] = await sql<{ id: string }[]>`insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    values (${otherGuildId}, ${actorId}, 'moderation.warn', ${sql.json({ reason: 'Other guild', targetId })}) returning id::text`

  let actorPermissions = p.MANAGE_GUILD | p.MODERATE_MEMBERS
  let targetPosition = 4
  let banned = true
  const writes: { path: string; method: string; audit: string; body?: unknown }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, init?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    const method = init?.method ?? 'GET'
    if (method !== 'GET') {
      const header = new Headers(init?.headers).get('X-Audit-Log-Reason') ?? ''
      if (header.length > 512) return new Response(null, { status: 400 })
      const audit = decodeURIComponent(header)
      writes.push({ path, method, audit, ...(init?.body && { body: JSON.parse(String(init.body)) }) })
      if (path === `/guilds/${guildId}/bans/${bannedId}` && method === 'DELETE') {
        if (!banned) return new Response(null, { status: 404 })
        banned = false
        return new Response(null, { status: 204 })
      }
      assert.equal(path, `/guilds/${guildId}/members/${targetId}`)
      assert.equal(method, 'PATCH')
      return new Response(null, { status: 204 })
    }
    if (path === '/users/@me') return Response.json({ id: actorId, username: 'Fixture moderator' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Cases Fixture', permissions: String(p.MANAGE_GUILD) }])
    if (path === `/guilds/${guildId}`) return Response.json({ owner_id: ownerId })
    if (path === `/guilds/${guildId}/roles`) return Response.json([
      { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
      { id: actorRole, name: 'Moderator', position: 3, permissions: String(actorPermissions), managed: false },
      { id: botRole, name: 'Prism', position: 5, permissions: String(p.MODERATE_MEMBERS | p.BAN_MEMBERS), managed: true },
      { id: targetRole, name: 'Member', position: targetPosition, permissions: '0', managed: false },
    ])
    if (path.endsWith(`/members/${actorId}`)) return Response.json({ roles: [actorRole] })
    if (path.endsWith(`/members/${bot.discordBotId}`)) return Response.json({ roles: [botRole] })
    if (path.endsWith(`/members/${targetId}`)) return Response.json({ roles: [targetRole] })
    assert.fail(`Unexpected Discord read ${path}`)
  })

  const unban = slash([opt('user', bannedId), opt('reason', 'Appeal granted')])
  const untimeout = slash([{ type: 6, name: 'member', value: targetId }, opt('reason', 'Dispute resolved')])
  assert.match(await handleModCommand(config, bot, ctx, 'unban', unban), /need the relevant moderation permission/)
  assert.match(await handleModCommand(config, bot, ctx, 'untimeout', untimeout), /below both your highest role/)
  assert.equal(writes.length, 0)

  actorPermissions |= p.BAN_MEMBERS
  targetPosition = 1
  assert.match(await handleModCommand(config, bot, ctx, 'unban', unban), /Unbanned.*case was recorded/)
  assert.match(await handleModCommand(config, bot, ctx, 'untimeout', untimeout), /Removed the timeout.*case was recorded/)
  assert.deepEqual(writes, [
    { path: `/guilds/${guildId}/bans/${bannedId}`, method: 'DELETE', audit: `Prism /unban by Discord user ${actorId}: Appeal granted` },
    { path: `/guilds/${guildId}/members/${targetId}`, method: 'PATCH', audit: `Prism /untimeout by Discord user ${actorId}: Dispute resolved`,
      body: { communication_disabled_until: null } },
  ])

  const list = await handleModCommand(config, bot, ctx, 'case', subcommand('list', [opt('type', 'unban')]))
  const id = /#(\d+) · Unban/.exec(list)?.[1]
  assert.ok(id, list)
  assert.doesNotMatch(list, /Dispute resolved/)
  const details = await handleModCommand(config, bot, ctx, 'case', subcommand('view', [opt('id', id)]))
  assert.match(details, new RegExp(`Moderator · <@${actorId}>`))
  assert.match(details, /Reason · Appeal granted/)
  assert.match(await handleModCommand(config, bot, ctx, 'case', subcommand('view', [opt('id', privateCase!.id)])), /not found/)

  const response = await readCases(new NextRequest(`${origin}/api/dashboard/cases?guildId=${guildId}&id=${id}`, { headers: { Cookie: cookie } }))
  assert.equal(response.status, 200)
  const history = await response.json()
  assert.equal(history.total, 1)
  assert.equal(history.cases[0]?.id, id)
  assert.equal(history.cases[0]?.eventType, 'moderation.unban')
  assert.equal(history.cases[0]?.actorId, actorId)
  assert.deepEqual(history.cases[0]?.details, { targetId: bannedId, reason: 'Appeal granted', source: 'command' })
  const foreign = await readCases(new NextRequest(`${origin}/api/dashboard/cases?guildId=${guildId}&id=${privateCase!.id}`, { headers: { Cookie: cookie } }))
  assert.equal((await foreign.json()).total, 0)

  banned = true
  const dashboard = await changeResource(new NextRequest(`${origin}/api/dashboard/resources`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, Cookie: cookie },
    body: JSON.stringify({ guildId, changes: { kind: 'moderation', action: 'unban', userId: bannedId, minutes: 0, reason: 'Second appeal' } }),
  }))
  assert.equal(dashboard.status, 204)
  assert.equal(writes.at(-1)?.audit, `Prism Dashboard by Discord user ${actorId}: Second appeal`)
  assert.match(await handleModCommand(config, bot, ctx, 'unban', unban), /not banned/)
  banned = true
  const longReason = 'ทบทวนคำร้องแล้ว'.repeat(15)
  assert.match(await handleModCommand(config, bot, ctx, 'unban', slash([opt('user', bannedId), opt('reason', longReason)])), /Unbanned/)
  assert.match(writes.at(-1)?.audit ?? '', new RegExp(`Prism /unban by Discord user ${actorId}: ทบทวน`))
  banned = true
  assert.match(await handleModCommand(config, bot, ctx, 'unban', slash([opt('user', bannedId), opt('reason', longReason)])), /Unbanned/)
  const rows = await sql<{ event_type: string; reason: string }[]>`
    select event_type, details->>'reason' as reason from prism.audit_logs where guild_id = ${guildId} order by id`
  assert.deepEqual(rows.map(row => row.event_type), ['moderation.unban', 'moderation.timeout_removed', 'moderation.unban', 'moderation.unban', 'moderation.unban'])
  assert.equal(rows.at(-1)?.reason, longReason)
})
