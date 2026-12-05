import assert from 'node:assert/strict'
import test from 'node:test'
import { permissionBits as p } from '../lib/discord/permissions'
import { getReadiness } from '../lib/dashboard/readiness-server'

const ids = { guild: '1210000000000000001', bot: '1210000000000000003', botRole: '1210000000000000005', channel: '1210000000000000007' }
const root = '/api/v10/guilds/' + ids.guild

function env(token: string | undefined) {
  process.env.DISCORD_APPLICATION_ID = ids.bot
  delete process.env.PRISM_MEMBER_EVENTS_TOKEN
  delete process.env.SUPABASE_DATABASE_URL
  if (token === undefined) delete process.env.DISCORD_BOT_TOKEN
  else process.env.DISCORD_BOT_TOKEN = token
}

test('readiness reports Needs setup without a bot connection and makes no Discord request', async t => {
  env(undefined)
  const fetch = t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 500 }))
  assert.deepEqual(await getReadiness(ids.guild), { state: 'unconfigured' })
  assert.equal(fetch.mock.callCount(), 0)
})

test('readiness reports Can’t check when Prism is not in the server', async t => {
  env('fixture')
  t.mock.method(globalThis, 'fetch', async () => new Response(null, { status: 403 }))
  assert.deepEqual(await getReadiness(ids.guild), { state: 'unavailable' })
})

test('readiness only reads Discord, only for this server, and needs the settings database to call anything ready', async t => {
  env('fixture')
  const calls: { path: string; method: string }[] = []
  t.mock.method(globalThis, 'fetch', async (input: string | URL, init?: RequestInit) => {
    const { pathname } = new URL(input)
    calls.push({ path: pathname, method: init?.method ?? 'GET' })
    if (pathname === '/api/v10/applications/@me') return Response.json({ id: ids.bot, flags: 1 << 15, interactions_endpoint_url: null })
    if (pathname === root) return Response.json({ id: ids.guild, owner_id: '1210000000000000099' })
    if (pathname === root + '/roles') return Response.json([
      { id: ids.guild, name: '@everyone', position: 0, managed: false, permissions: (p.VIEW_CHANNEL | p.SEND_MESSAGES).toString() },
      { id: ids.botRole, name: 'Prism', position: 2, managed: true, permissions: '0', tags: { bot_id: ids.bot } },
    ])
    if (pathname === root + '/members/' + ids.bot) return Response.json({ roles: [ids.botRole] })
    if (pathname === root + '/channels') return Response.json([{ id: ids.channel, name: 'general', type: 0, permission_overwrites: [] }])
    return new Response(null, { status: 404 })
  })
  const first = await getReadiness(ids.guild)
  assert.equal(first.state, 'ready')
  if (first.state !== 'ready') return
  assert.equal(first.value.length, 20)
  assert.ok(first.value.every(module => module.status === 'cant-check'), 'no settings database: nothing is called ready or off')
  const shards = first.value.find(module => module.id === 'shards')!
  assert.equal(shards.checks.find(check => check.label === 'Interactions endpoint')?.state, 'fail')
  assert.ok(calls.every(call => call.method === 'GET'))
  assert.ok(calls.every(call => call.path.startsWith(root) || call.path === '/api/v10/applications/@me'))
  assert.deepEqual(await getReadiness(ids.guild), first, 'a second run returns the same result')
})
