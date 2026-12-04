import assert from 'node:assert/strict'
import { test } from 'node:test'
import { prioritizeInstalledGuilds } from '../lib/dashboard/guild-presence'

const bot = { discordBotId: '1200000000000000001', discordBotToken: 'fixture-token' }
const absent = { id: '1100000000000000001', name: 'Invite only', iconUrl: null }
const installed = { id: '1100000000000000002', name: 'Manage this', iconUrl: null, manager: true }
const guilds = [absent, installed]

test('prioritizes verified Prism memberships without granting new dashboard access', async t => {
  const mock = t.mock.method(globalThis, 'fetch', async (url: string, init: RequestInit) => {
    assert.equal(new Headers(init.headers).get('authorization'), 'Bot fixture-token')
    return Response.json(url.endsWith('/users/@me') ? { id: bot.discordBotId, bot: true }
      : [{ id: installed.id }, { id: '1100000000000000003' }])
  })
  assert.deepEqual(await prioritizeInstalledGuilds(bot, guilds), [
    { ...installed, botPresence: 'installed' },
    { ...absent, botPresence: 'not-installed' },
  ])
  assert.equal(mock.mock.callCount(), 2)
})

test('preserves confirmed servers but leaves others unverified on a rate-limited page', async t => {
  const firstPage = Array.from({ length: 200 }, (_, i) => ({ id: String(BigInt(installed.id) + BigInt(i)) }))
  let after: string | null = null
  t.mock.method(globalThis, 'fetch', async (input: string) => {
    const url = new URL(input)
    if (url.pathname.endsWith('/users/@me')) return Response.json({ id: bot.discordBotId, bot: true })
    after = url.searchParams.get('after')
    return after ? new Response(null, { status: 429 }) : Response.json(firstPage)
  })
  assert.deepEqual(await prioritizeInstalledGuilds(bot, guilds), [{ ...installed, botPresence: 'installed' }, absent])
  assert.equal(after, firstPage.at(-1)?.id)
})

test('does not trust a different bot account or a malformed guild page', async t => {
  let matchingAccount = false
  t.mock.method(globalThis, 'fetch', async (url: string) => Response.json(url.endsWith('/users/@me')
    ? { id: matchingAccount ? bot.discordBotId : installed.id, bot: true }
    : [{ id: installed.id }, {}]))
  assert.deepEqual(await prioritizeInstalledGuilds(bot, guilds), guilds)
  matchingAccount = true
  assert.deepEqual(await prioritizeInstalledGuilds(bot, guilds), guilds)
})

test('finds memberships beyond the first page', async t => {
  const firstPage = Array.from({ length: 200 }, (_, i) => ({ id: String(1000000000000000000n + BigInt(i)) }))
  t.mock.method(globalThis, 'fetch', async (url: string) => Response.json(url.endsWith('/users/@me')
    ? { id: bot.discordBotId, bot: true }
    : url.includes('&after=') ? [{ id: installed.id }] : firstPage))
  assert.deepEqual(await prioritizeInstalledGuilds(bot, guilds), [
    { ...installed, botPresence: 'installed' },
    { ...absent, botPresence: 'not-installed' },
  ])
})
