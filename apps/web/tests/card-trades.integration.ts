import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { dashboardConfig } from '../lib/dashboard/config'
import { defaultCommunity } from '../lib/community/settings'
import { handleToolCommand, handleTradeButton } from '../lib/community/tools-runtime'
import type { InteractionContext, Runtime } from '../lib/community/runtime'
import { parseTradeButton, tradeButtonId } from '../lib/cards/discord'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with prism.cards, prism.user_cards, prism.wallets,
// prism.transactions and migration 20261205000600 to run the database tests.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1960000000000000002'
const channelId = '1960000000000000010'
const alice = '1960000000000000021'
const bob = '1960000000000000022'
const carol = '1960000000000000023'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1960000000000000001', DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'f6'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})

const settings = () => { const value = defaultCommunity(); value.shards.enabled = true; return value }
const context = (userId: string, messageId: string | null = null): InteractionContext => ({
  guildId, channelId, messageId, guildName: 'Trade test', locale: 'en',
  member: { userId, name: 'member', roles: [], permissions: 0n, bot: false },
})
let interaction = 1960000000000000100n
const tradeCommand = (from: string, options: Record<string, string | number>, users: Record<string, { bot?: boolean }> = { [bob]: {}, [carol]: {} }) => ({
  id: String(interaction++),
  data: { name: 'cards', options: [{ type: 1, name: 'trade', options: Object.entries(options).map(([name, value]) => ({ name, value })) }],
    resolved: { users: Object.fromEntries(Object.entries(users).map(([id, user]) => [id, { id, ...user }])) } },
  from,
})

function fakeDiscord(failPost = false) {
  const calls: { method: string; path: string; body: Record<string, unknown> }[] = []
  const rt: Runtime = {
    config: dashboardConfig()!, botId: '1960000000000000001', origin,
    async discord(path, init) {
      calls.push({ method: init?.method ?? 'GET', path, body: init?.body ? JSON.parse(String(init.body)) : {} })
      if (failPost && init?.method === 'POST') return new Response(null, { status: 403 })
      return Response.json({ id: '1960000000000000500' })
    },
  }
  return { rt, calls }
}

test('trade buttons carry only the action and the trade number', () => {
  assert.deepEqual(parseTradeButton(tradeButtonId('accept', 42)), { action: 'accept', tradeId: 42 })
  assert.equal(parseTradeButton('prism:trade:accept:0'), null)
  assert.equal(parseTradeButton('prism:trade:steal:1'), null)
})

test('a card trade swaps one copy each and moves Shards once, only when the target accepts', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.card_trades where guild_id = ${guildId}`
  await sql`delete from prism.transactions where guild_id = ${guildId}`
  await sql`delete from prism.user_cards where guild_id = ${guildId}`
  await sql`delete from prism.wallets where guild_id = ${guildId}`
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, 'Trade test') on conflict (guild_id) do nothing`
  for (const [id, name, rarity] of [['N-001', 'Static Shard', 'common'], ['N-003', 'Prism Moth', 'rare']] as const)
    await sql`insert into prism.cards (card_id, name, rarity) values (${id}, ${name}, ${rarity}) on conflict do nothing`
  await sql`insert into prism.user_cards (guild_id, user_id, card_id) values (${guildId}, ${alice}, 'N-001'), (${guildId}, ${bob}, 'N-003')`
  await sql`insert into prism.wallets (guild_id, user_id, balance) values (${guildId}, ${bob}, 40)`

  const { rt, calls } = fakeDiscord()
  const run = (command: ReturnType<typeof tradeCommand>) =>
    handleToolCommand(rt, context(command.from), 'cards', { id: command.id, data: command.data }, settings())

  assert.match(await run(tradeCommand(alice, { member: alice, give: 'N-001' }, { [alice]: {} })) ?? '', /another member/)
  assert.match(await run(tradeCommand(alice, { member: carol, give: 'N-001' }, { [carol]: { bot: true } })) ?? '', /not a bot/)
  assert.match(await run(tradeCommand(alice, { member: bob, give: 'N-003' })) ?? '', /don’t own/)
  assert.match(await run(tradeCommand(alice, { member: bob, give: 'X-999' })) ?? '', /does not exist/)
  assert.equal(calls.length, 0, 'nothing is posted for a refused offer')

  const offer = tradeCommand(alice, { member: bob, give: 'n-001', want: 'N-003', shards: 50 })
  assert.match(await run(offer) ?? '', /Offer sent to <@1960000000000000022>/)
  assert.equal(await run(offer), (await run(offer)), 'a retried command keeps one offer')
  const [trade] = await sql<{ id: number }[]>`select id::int from prism.card_trades where guild_id = ${guildId}`
  const posts = calls.filter(call => call.method === 'POST')
  assert.equal(posts[0]!.path, `/channels/${channelId}/messages`)
  assert.deepEqual(posts[0]!.body.allowed_mentions, { users: [bob] })
  assert.equal(posts[0]!.body.nonce, posts.at(-1)!.body.nonce, 'retries reuse the nonce, so Discord keeps one message')
  const accept = tradeButtonId('accept', trade!.id)

  assert.match(await handleTradeButton(rt, context(carol, '1960000000000000500'), accept, settings()), /not for you/)
  assert.match(await handleTradeButton(rt, context(alice, '1960000000000000500'), accept, settings()), /not for you/, 'the proposer cannot accept their own offer')
  assert.match(await handleTradeButton(rt, context(bob, '1960000000000000500'), accept, settings()), /need 50 Shards/)
  const [still] = await sql<{ status: string }[]>`select status from prism.card_trades where id = ${trade!.id}`
  assert.equal(still!.status, 'pending', 'too few Shards leaves the offer open')

  await sql`update prism.wallets set balance = 60 where guild_id = ${guildId} and user_id = ${bob}`
  const [first, second] = await Promise.all([
    handleTradeButton(rt, context(bob, '1960000000000000500'), accept, settings()),
    handleTradeButton(rt, context(bob, '1960000000000000500'), accept, settings()),
  ])
  assert.deepEqual([first, second].map(text => /accepted/.test(text) ? 'ok' : /already closed/.test(text) ? 'closed' : text).sort(), ['closed', 'ok'])

  const owners = await sql<{ user_id: string; card_id: string }[]>`select user_id, card_id from prism.user_cards where guild_id = ${guildId} order by card_id`
  assert.deepEqual(owners.map(row => [row.card_id, row.user_id]), [['N-001', bob], ['N-003', alice]])
  const wallets = await sql<{ user_id: string; balance: string }[]>`select user_id, balance::text from prism.wallets where guild_id = ${guildId} order by user_id`
  assert.deepEqual(wallets.map(row => [row.user_id, row.balance]), [[alice, '50'], [bob, '10']])
  const ledger = await sql<{ count: number }[]>`select count(*)::int from prism.transactions where guild_id = ${guildId} and type = 'card_trade'`
  assert.equal(ledger[0]!.count, 2)
  const edit = calls.filter(call => call.method === 'PATCH').at(-1)!
  assert.deepEqual(edit.body.components, [], 'the offer loses its buttons after the decision')
  assert.match(String(edit.body.content), /accepted/)
})

test('either side can close an offer, and a failed post cancels it', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.card_trades where guild_id = ${guildId}`
  await sql`delete from prism.user_cards where guild_id = ${guildId}`
  await sql`insert into prism.user_cards (guild_id, user_id, card_id) values (${guildId}, ${alice}, 'N-001')`

  const failing = fakeDiscord(true)
  const command = tradeCommand(alice, { member: bob, give: 'N-001' })
  assert.match(await handleToolCommand(failing.rt, context(alice), 'cards', { id: command.id, data: command.data }, settings()) ?? '', /cannot post/)
  const [cancelled] = await sql<{ status: string }[]>`select status from prism.card_trades where guild_id = ${guildId}`
  assert.equal(cancelled!.status, 'cancelled')

  const { rt } = fakeDiscord()
  const gift = tradeCommand(alice, { member: bob, give: 'N-001' })
  await handleToolCommand(rt, context(alice), 'cards', { id: gift.id, data: gift.data }, settings())
  const [open] = await sql<{ id: number }[]>`select id::int from prism.card_trades where guild_id = ${guildId} and status = 'pending'`
  assert.match(await handleTradeButton(rt, context(bob), tradeButtonId('decline', open!.id), settings()), /declined/)
  assert.match(await handleTradeButton(rt, context(bob), tradeButtonId('accept', open!.id), settings()), /already closed/)
  const owners = await sql<{ user_id: string }[]>`select user_id from prism.user_cards where guild_id = ${guildId}`
  assert.deepEqual(owners.map(row => row.user_id), [alice], 'a declined gift stays with the proposer')
})
