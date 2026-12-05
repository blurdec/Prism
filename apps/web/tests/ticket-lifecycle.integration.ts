import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { rateTicket, reopenTicket } from '../lib/community/database'
import { handleTicketRating, type Runtime } from '../lib/community/runtime'
import { parseTicketCustomId, parseTicketRating, ticketRatingPayload, ticketWelcomePayload } from '../lib/community/tickets'
import type { DashboardConfig } from '../lib/dashboard/config'
import { readTicketInsights } from '../lib/dashboard/ticket-insights'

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
