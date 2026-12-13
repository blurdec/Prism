import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import test from 'node:test'
import { refreshWorkflowCommands, workflowNeedsSync } from '../lib/community/commands'
import { defaultCommunity } from '../lib/community/settings'
import { database } from '../lib/dashboard/database'
import type { DashboardConfig } from '../lib/dashboard/config'
import { readInviteTracking } from '../lib/dashboard/invite-tracking-server'
import { audit, createGiveaway, enterGiveaway, readGiveaway, setGiveawayMessage } from '../lib/community/database'
import { finishGiveaway, type InteractionContext, type Runtime } from '../lib/community/runtime'
import { handleActivitySlash } from '../lib/community/activity-slash-server'
import { permissionBits } from '../lib/discord/permissions'

const databaseUrl = process.env.PRISM_TEST_DATABASE_URL
const guildId = '1100000000000000711'
const channelId = '1100000000000000712'
const userId = '1100000000000000713'
const other = '1100000000000000714'
const config: DashboardConfig = {
  origin: 'https://prism.test', clientId: '1100000000000000715', clientSecret: 'fixture', sessionSecret: 'a1'.repeat(32),
  redirectUri: 'https://prism.test/api/auth/callback', secure: true, databaseUrl: databaseUrl ?? '',
}
const context: InteractionContext = { guildId, channelId, messageId: null, guildName: 'Fixture', locale: 'en',
  member: { userId, name: 'Tester', bot: false, roles: [], permissions: 0n } }

test('Giveaway slash shares the dashboard draw, rejects members, and announces only once', { skip: !databaseUrl }, async () => {
  const calls: string[] = []
  const runtime: Runtime = { config, botId: config.clientId, origin: config.origin, discord: async (path, init) => {
    calls.push(init?.method + ' ' + path)
    return Response.json({})
  } }
  const giveaway = await createGiveaway(config, guildId, 'Fixture', userId, {
    requestId: randomUUID(), channelId, prize: 'Fixture prize', winners: 1, minutes: 10, requiredRoleId: null,
  })
  assert.ok(giveaway)
  await setGiveawayMessage(config, giveaway.id, '1100000000000000716')
  await enterGiveaway(config, guildId, giveaway.id, userId)
  const input = (mode: string) => ({ options: [{ type: 1, name: mode, options: [{ name: 'id', value: giveaway.id }] }] })
  assert.match(await handleActivitySlash(runtime, context, 'giveaway', input('end')), /Manage Server/)
  assert.equal(calls.length, 0)
  const moderator = { ...context, member: { ...context.member, permissions: permissionBits.MANAGE_GUILD } }
  await Promise.all([
    handleActivitySlash(runtime, moderator, 'giveaway', input('end')),
    finishGiveaway(runtime, guildId, giveaway.id, 'end'),
  ])
  assert.equal(calls.filter(call => call.startsWith('POST ')).length, 1)
  assert.match(await handleActivitySlash(runtime, moderator, 'giveaway', input('reroll')), /no replacement entrants/)
  const saved = await readGiveaway(config, guildId, giveaway.id)
  assert.equal(saved?.rounds, 1)
  assert.deepEqual(saved?.winnerIds, [userId])
})

test('Invite slash reads the same 30-day inferred counts and deterministic ranking as Dashboard', { skip: !databaseUrl }, async () => {
  // Different guild from Giveaways and independent from the live server.
  const guildId = '1100000000000000717'
  const sql = database(config)
  await audit(config, guildId, 'Fixture', userId, 'fixture.test', {})
  await sql`delete from prism_community.invite_joins where guild_id = ${guildId}`
  await sql`insert into prism_community.invite_tracking (guild_id, enabled) values (${guildId}, true)
    on conflict (guild_id) do update set enabled = true`
  await sql`
    insert into prism_community.invite_joins (guild_id, event_key, member_id, inviter_id, joined_at)
    values
      (${guildId}, ${'1'.repeat(64)}, ${userId}, ${other}, now()),
      (${guildId}, ${'2'.repeat(64)}, ${other}, ${userId}, now()),
      (${guildId}, ${'3'.repeat(64)}, ${other}, ${userId}, now() - interval '31 days'),
      (${guildId}, ${'4'.repeat(64)}, ${other}, null, now())
  `
  const contextForGuild = { ...context, guildId }
  const report = await readInviteTracking(config, guildId, userId)
  const rt = { config, origin: config.origin, botId: config.clientId, discord: async () => { throw new Error('Unexpected Discord call') } }
  assert.equal(report.personal, 1)
  assert.equal(report.matched, 2)
  assert.equal(report.unknown, 1)
  assert.match(await handleActivitySlash(rt, contextForGuild, 'invites', {}), /Your matched invites: 1/)
  const leaderboard = await handleActivitySlash(rt, contextForGuild, 'invite', { options: [{ type: 1, name: 'leaderboard' }] })
  for (const [index, row] of report.inviters.entries()) assert.ok(leaderboard.includes(`${index + 1}. <@${row.id}> · ${row.joins}`))
})


test('/help can refresh enabled workflow commands without deleting server commands', async t => {
  const settings = defaultCommunity()
  settings.chambers.enabled = true
  const current = [{ id: '1100000000000000770', type: 1, name: 'voice', description: 'Outdated' },
    { id: '1100000000000000771', type: 1, name: 'rules', description: 'Server command' }]
  assert.equal(workflowNeedsSync(current, settings), true)
  const calls: { url: string; method: string | undefined; data: Record<string, unknown> }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string | URL, init?: RequestInit) => {
    calls.push({ url: String(url), method: init?.method, data: JSON.parse(String(init?.body ?? '{}')) })
    return new Response(null, { status: 204 })
  })
  assert.equal(await refreshWorkflowCommands({ discordBotId: config.clientId, discordBotToken: 'fixture' }, guildId, settings, current), null)
  assert.equal(calls.length, 1)
  assert.equal(calls[0]?.method, 'PATCH')
  assert.ok(calls[0]?.url.endsWith('/1100000000000000770'))
  assert.equal(Array.isArray(calls[0]?.data.options), true)
})

test('enabling moderation bounds parallel writes and retries only the rate-limited command', async t => {
  const settings = defaultCommunity()
  settings.modCommands.enabled = true
  const posted = new Map<string, number>()
  let concurrent = 0, peak = 0
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const name = JSON.parse(String(init.body)).name
    posted.set(name, (posted.get(name) ?? 0) + 1)
    peak = Math.max(peak, ++concurrent)
    await Promise.resolve()
    concurrent--
    if (name === 'case' && posted.get(name) === 1) return new Response(null, { status: 429, headers: { 'Retry-After': '0.01' } })
    return new Response(null, { status: 204 })
  })
  assert.equal(await refreshWorkflowCommands({ discordBotId: config.clientId, discordBotToken: 'fixture' }, guildId, settings, []), null)
  assert.ok(peak <= 4 && posted.size > 4)
  assert.equal(posted.get('case'), 2)
  for (const [name, count] of posted) if (name !== 'case') assert.equal(count, 1)
})
