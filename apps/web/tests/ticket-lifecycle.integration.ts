import assert from 'node:assert/strict'
import { test, type TestContext } from 'node:test'
import postgres from 'postgres'
import { NextRequest } from 'next/server'
import { POST as ticketDashboardAction } from '../app/api/dashboard/tickets/route'
import { GET as openTranscript } from '../app/api/transcripts/[ticketId]/route'
import { rateTicket, reopenTicket, saveTranscript } from '../lib/community/database'
import { handleTicketCommand, handleTicketRating, type InteractionContext, type Runtime } from '../lib/community/runtime'
import { defaultCommunity } from '../lib/community/settings'
import { parseTicketCustomId, parseTicketRating, signTranscriptLink, ticketRatingPayload, ticketWelcomePayload } from '../lib/community/tickets'
import type { DashboardConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { readTicketInsights } from '../lib/dashboard/ticket-insights'
import { permissionBits as p } from '../lib/discord/permissions'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const secret = 'a7'.repeat(32)
const guildId = '1970000000000000002'
const owner = '1970000000000000003'
const config = { databaseUrl: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture', sessionSecret: secret } as DashboardConfig
const skip = { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }

test('closed tickets show Reopen instead of Close, and the button parses', () => {
  const buttons = (status: 'open' | 'closed') => (ticketWelcomePayload({ ticketId: '5', ownerId: owner, staffRoleId: '1970000000000000009', status, claimedBy: null })
    .components[0]!.components[1] as { components: { label: string; custom_id: string }[] }).components.map(button => button.label)
  assert.deepEqual(buttons('open'), ['Claim', 'Close'])
  assert.deepEqual(buttons('closed'), ['Claim', 'Reopen'])
  assert.deepEqual(parseTicketCustomId('prism:ticket:reopen:5'), { action: 'reopen', ticketId: '5' })
})

test('rating buttons are signed for one ticket and one member', () => {
  const payload = ticketRatingPayload({ guildId, guildName: 'Test', ticketId: '42', ownerId: owner, secret, nonce: 'n' })
  const ids = payload.components[0]!.components.map(button => button.custom_id)
  assert.equal(ids.length, 5)
  assert.ok(ids.every(id => id.length <= 100))
  assert.deepEqual(parseTicketRating(ids[3]!, owner, secret), { guildId, ticketId: '42', score: 4 })
  assert.equal(parseTicketRating(ids[3]!, '1970000000000000004', secret), null, 'someone else cannot use the owner’s buttons')
  assert.equal(parseTicketRating(ids[3]!, owner, 'b8'.repeat(32)), null)
})

test('reopen, rating and SLA numbers against a real database', skip, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.audit_logs where guild_id = ${guildId}`
  await sql`delete from prism.tickets where guild_id = ${guildId}`
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, 'Test') on conflict do nothing`
  const [closed] = await sql<{ id: string }[]>`insert into prism.tickets (guild_id, owner_id, channel_id, status, created_at, closed_at, closed_by)
    values (${guildId}, ${owner}, '1970000000000000020', 'closed', now() - interval '3 hours', now() - interval '1 hour', ${owner}) returning id::text`
  await sql`insert into prism.audit_logs (guild_id, actor_id, event_type, details, created_at)
    values (${guildId}, '1970000000000000005', 'ticket.claimed', ${sql.json({ ticketId: closed!.id })}, now() - interval '150 minutes')`

  // Rating: only the owner, only once, only while closed.
  assert.equal(await rateTicket(config, guildId, closed!.id, '1970000000000000004', 5), false)
  assert.equal(await rateTicket(config, guildId, closed!.id, owner, 4), true)
  assert.equal(await rateTicket(config, guildId, closed!.id, owner, 1), false)
  const runtime = { config } as Runtime
  const id = ticketRatingPayload({ guildId, guildName: 'Test', ticketId: closed!.id, ownerId: owner, secret, nonce: 'n' }).components[0]!.components[4]!.custom_id
  assert.equal(await handleTicketRating(runtime, id, owner), 'This ticket was already rated.')

  // SLA: claimed 30 minutes after opening; one open ticket waiting over a day.
  await sql`insert into prism.tickets (guild_id, owner_id, status, created_at) values (${guildId}, '1970000000000000006', 'open', now() - interval '2 days')`
  const insights = await readTicketInsights(config, guildId, 7)
  assert.equal(Math.round(insights.medianClaimSeconds!), 1800)
  assert.equal(insights.unclaimedOver24h, 1)
  assert.equal(insights.ratingAverage, 4)
  assert.equal(insights.ratingCount, 1)

  // Reopen works once, and never while the owner has another open ticket.
  const reopened = await reopenTicket(config, guildId, closed!.id)
  assert.equal(reopened?.status, 'open')
  assert.equal(reopened?.closedBy, null)
  assert.equal(await reopenTicket(config, guildId, closed!.id), null, 'already open')
  await sql`update prism.tickets set status = 'closed' where id = ${closed!.id}::bigint`
  await sql`insert into prism.tickets (guild_id, owner_id, status) values (${guildId}, ${owner}, 'open')`
  assert.equal(await reopenTicket(config, guildId, closed!.id), null, 'one open ticket per member')
})

const commandGuild = '1970000000000000010'
const ticketChannel = '1970000000000000011'
const botId = '1970000000000000012'
const staffId = '1970000000000000013'
const guestId = '1970000000000000014'
const staffRole = '1970000000000000015'
const origin = 'https://prism.ticket.test'
const commandConfig: DashboardConfig = {
  ...config, clientId: botId, clientSecret: 'fixture', redirectUri: origin + '/api/auth/callback', origin, secure: true,
}
const context: InteractionContext = {
  guildId: commandGuild, channelId: ticketChannel, messageId: null, guildName: 'Ticket command fixture', locale: 'en',
  member: { userId: staffId, name: 'Staff', roles: [staffRole], permissions: p.VIEW_CHANNEL, bot: false },
}

async function commandTicket(t: TestContext, status: 'open' | 'closed') {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`insert into prism.guilds (guild_id, name, settings_json)
    values (${commandGuild}, 'Ticket command fixture', ${sql.json({ tickets: { ...defaultCommunity().tickets, staffRoleId: staffRole } })})
    on conflict (guild_id) do update set settings_json = excluded.settings_json`
  await sql`delete from prism.tickets where guild_id = ${commandGuild}`
  const [row] = await sql<{ id: string }[]>`insert into prism.tickets (guild_id, owner_id, channel_id, status)
    values (${commandGuild}, ${owner}, ${ticketChannel}, ${status}) returning id::text`
  return { sql, ticketId: row!.id }
}

function useCommandEnvironment(t: TestContext) {
  for (const [name, value] of Object.entries({
    DISCORD_APPLICATION_ID: botId, DISCORD_CLIENT_SECRET: commandConfig.clientSecret, DISCORD_REDIRECT_URI: commandConfig.redirectUri,
    DISCORD_BOT_TOKEN: 'fixture', DASHBOARD_SESSION_SECRET: secret, SUPABASE_DATABASE_URL: commandConfig.databaseUrl,
  })) {
    const previous = process.env[name]
    process.env[name] = value
    t.after(() => {
      if (previous === undefined) delete process.env[name]
      else process.env[name] = previous
    })
  }
}

test('transcript links cannot be opened without signing in', async t => {
  useCommandEnvironment(t)
  const { url } = signTranscriptLink(origin, secret, commandGuild, '99', staffId)
  const response = await openTranscript(new NextRequest(url), { params: Promise.resolve({ ticketId: '99' }) })
  assert.equal(response.status, 401)
})

test('only ticket staff can add or remove a guest from an active ticket', skip, async t => {
  const { sql, ticketId } = await commandTicket(t, 'open')
  let overwrite: { id: string; type: number; allow: string; deny: string } | null = null
  const rt: Runtime = { config: commandConfig, botId, origin, async discord(path, init) {
    if (path === `/guilds/${commandGuild}/members/${guestId}` && init?.method === 'GET') return Response.json({ user: { id: guestId }, roles: [] })
    if (path === `/channels/${ticketChannel}` && init?.method === 'GET') {
      return Response.json({ id: ticketChannel, guild_id: commandGuild, type: 0, permission_overwrites: overwrite ? [overwrite] : [] })
    }
    assert.equal(path, `/channels/${ticketChannel}/permissions/${guestId}`)
    if (init?.method === 'PUT') overwrite = { id: guestId, ...JSON.parse(String(init.body)) }
    else if (init?.method === 'DELETE') overwrite = null
    else return new Response(null, { status: 405 })
    return new Response(null, { status: 204 })
  } }
  const opener = { ...context, member: { ...context.member, userId: owner, roles: [] } }
  assert.match(await handleTicketCommand(rt, opener, 'add', guestId), /only the staff/i)
  assert.match(await handleTicketCommand(rt, context, 'remove', owner), /ticket opener/i)
  assert.equal(overwrite, null)
  assert.match(await handleTicketCommand(rt, context, 'add', guestId), /added/i)
  assert.deepEqual(overwrite, { id: guestId, type: 1, allow: '117760', deny: '0' })
  assert.match(await handleTicketCommand(rt, context, 'remove', guestId), /removed/i)
  assert.equal(overwrite, null)
  await sql`update prism.tickets set status = 'closed' where id = ${ticketId}::bigint`
  assert.match(await handleTicketCommand(rt, context, 'add', guestId), /already closed/i)
  assert.equal(overwrite, null)
})

test('a close cannot report a private channel when Discord rejects the new permissions', skip, async t => {
  await commandTicket(t, 'open')
  const rt: Runtime = { config: commandConfig, botId, origin, async discord(path, init) {
    if (path === `/channels/${ticketChannel}` && init?.method === 'PATCH') return new Response(null, { status: 403 })
    return new Response(null, { status: 404 })
  } }
  assert.match(await handleTicketCommand(rt, context, 'close'), /could not make the channel private/i)
})

test('a saved transcript link requires the requesting Discord account and current ticket access', skip, async t => {
  const { sql, ticketId } = await commandTicket(t, 'closed')
  const closedAt = '2026-12-11T08:00:00.000Z'
  await saveTranscript(commandConfig, commandGuild, {
    version: 2, ticketId, guildId: commandGuild, channelName: 'ticket-fixture', ownerId: owner, closedBy: staffId,
    openedAt: '2026-12-11T07:00:00.000Z', closedAt, messages: [], truncated: false,
  }, 7)
  useCommandEnvironment(t)

  let staffRevoked = false
  let hasManageServer = false
  t.mock.method(globalThis, 'fetch', async (url: string, options?: RequestInit) => {
    const path = new URL(url).pathname.replace('/api/v10', '')
    if (path === '/users/@me') {
      const viewerId = new Headers(options?.headers).get('Authorization') === 'Bearer ticket-other' ? guestId : staffId
      return Response.json({ id: viewerId, username: 'ticket-fixture' })
    }
    if (path === '/users/@me/guilds') return Response.json([{ id: commandGuild, name: 'Fixture', permissions: hasManageServer ? '32' : '0' }])
    if (path === `/guilds/${commandGuild}`) return Response.json({ id: commandGuild, owner_id: owner })
    if (path === `/guilds/${commandGuild}/roles`) return Response.json([
      { id: commandGuild, position: 0, name: '@everyone', permissions: '0', managed: false },
      { id: staffRole, position: 1, name: 'Tickets', permissions: hasManageServer ? '32' : '0', managed: false },
    ])
    if (path === `/guilds/${commandGuild}/members/${staffId}`) return Response.json({ roles: staffRevoked ? [] : [staffRole] })
    if (path === `/guilds/${commandGuild}/members/${guestId}`) return Response.json({ roles: [staffRole] })
    if (path === `/guilds/${commandGuild}/members/${botId}`) return Response.json({ roles: [] })
    assert.fail('Unexpected Discord request: ' + path)
  })

  const rt: Runtime = { config: commandConfig, botId, origin, discord: globalThis.fetch }
  const opener = { ...context, member: { ...context.member, userId: owner, roles: [] } }
  assert.match(await handleTicketCommand(rt, opener, 'transcript', ticketId), /only the staff/i)
  const reply = await handleTicketCommand(rt, { ...context, channelId: guestId }, 'transcript', ticketId)
  const link = reply.match(/https:\/\/[^)\s>]+/)?.[0]
  assert.ok(link, 'a closed ticket produces a link even from another channel')
  const cookie = (token: string) => cookieName(commandConfig, 'session') + '=' + seal(commandConfig, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
  const open = (token?: string, url: string = link, accept = 'application/json') => openTranscript(new NextRequest(url, { headers: token ? {
    Cookie: cookie(token), Accept: accept,
  } : {} }), { params: Promise.resolve({ ticketId }) })
  assert.equal((await open()).status, 401)
  assert.equal((await open('ticket-other')).status, 404, 'a different authorized staff member cannot use the link')
  const allowed = await open('ticket-staff')
  assert.equal(allowed.status, 200)
  assert.equal((await allowed.json()).ticketId, ticketId)
  const browser = await open('ticket-staff', link, 'text/html')
  assert.match(browser.headers.get('Content-Type') ?? '', /^text\/plain/)
  assert.match(await browser.text(), new RegExp(`^Ticket #${ticketId}`))
  hasManageServer = true
  const issued = await ticketDashboardAction(new NextRequest(origin + '/api/dashboard/tickets', {
    method: 'POST', body: JSON.stringify({ guildId: commandGuild, changes: { action: 'transcript', ticketId } }),
    headers: { Cookie: cookie('ticket-manager'), Origin: origin, 'Content-Type': 'application/json' },
  }))
  assert.equal(issued.status, 200)
  const { url: dashboardLink } = await issued.json()
  assert.equal((await open('ticket-manager', dashboardLink)).status, 200)
  staffRevoked = true
  assert.equal((await open('ticket-staff')).status, 404, 'the same logged-in account cannot use it after role removal')
  assert.equal((await open('ticket-manager', dashboardLink)).status, 404, 'the dashboard link also rechecks the current permissions')
  staffRevoked = false
  await sql`update prism.tickets set status = 'open' where id = ${ticketId}::bigint`
  assert.equal((await open('ticket-staff')).status, 404, 'a reopened ticket cannot expose its old transcript')
})
