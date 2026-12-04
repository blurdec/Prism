import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import { GET, POST } from '../app/api/dashboard/server-setup/route'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'
import { runBatch, type RunStore, type SetupContext } from '../lib/server-setup/discord'
import type { Run, RunItem } from '../lib/server-setup/database'
import { buildPlan, defaultOptions, permissionBit } from '../lib/server-setup/plan'
import { plainName } from '../lib/server-setup/names'

const origin = 'https://prism-bot-community.vercel.app'
const botId = '1700000000000000001'
const guildId = '1700000000000000002'
const viewerId = '1700000000000000003'
const viewerRole = '1700000000000000004'
const prismRole = '1700000000000000005'
// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with the migrations applied to run the database tests.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId, DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'c3'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const auth = discordOAuthConfig()!
const cookie = (token: string) => cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: token, expiresAt: nowSeconds() + 600 })
const manageEverything = permissionBit.MANAGE_CHANNELS | permissionBit.MANAGE_ROLES | permissionBit.VIEW_CHANNEL | permissionBit.SEND_MESSAGES
  | permissionBit.SEND_MESSAGES_IN_THREADS | permissionBit.READ_MESSAGE_HISTORY | permissionBit.MANAGE_MESSAGES | permissionBit.KICK_MEMBERS
  | permissionBit.BAN_MEMBERS | permissionBit.MODERATE_MEMBERS | permissionBit.VIEW_AUDIT_LOG | permissionBit.ADD_REACTIONS | permissionBit.EMBED_LINKS
  | permissionBit.ATTACH_FILES | permissionBit.CONNECT | permissionBit.SPEAK | permissionBit.USE_APPLICATION_COMMANDS

function write(changes: unknown, token: string, requestOrigin = origin) {
  return new NextRequest(origin + '/api/dashboard/server-setup', {
    method: 'POST', body: JSON.stringify({ guildId, changes }),
    headers: { 'Content-Type': 'application/json', Origin: requestOrigin, Cookie: cookie(token) },
  })
}

type FakeChannel = { id: string; name: string; type: number; parent_id: string | null; permission_overwrites: unknown[] }
type FakeRole = { id: string; name: string; position: number; permissions: string; managed: boolean }

// A small in-memory Discord guild. It lowercases and dashes text channel names like Discord does.
function fakeDiscord(options: { guildPermissions?: string; botPermissions?: bigint; viewerPermissions?: bigint } = {}) {
  let next = 1800000000000000000n
  const state = {
    channels: [{ id: '1700000000000000010', name: 'general', type: 0, parent_id: null, permission_overwrites: [] }] as FakeChannel[],
    roles: [
      { id: guildId, name: '@everyone', position: 0, permissions: '0', managed: false },
      { id: prismRole, name: 'Prism', position: 5, permissions: String(options.botPermissions ?? manageEverything), managed: true },
      { id: viewerRole, name: 'Owner team', position: 6, permissions: String(options.viewerPermissions ?? manageEverything), managed: false },
    ] as FakeRole[],
    writes: [] as { path: string; body: Record<string, unknown>; reason: string | null }[],
    respond: null as null | ((path: string, body: Record<string, unknown>) => Response | 'throw-after-create' | null),
  }
  async function handler(input: string | URL | Request, init?: RequestInit) {
    const path = new URL(String(input)).pathname.replace('/api/v10', '')
    const method = init?.method ?? 'GET'
    if (path === '/users/@me') return Response.json({ id: viewerId, username: 'fixture' })
    if (path === '/users/@me/guilds') return Response.json([{ id: guildId, name: 'Test server', permissions: options.guildPermissions ?? String(1n << 5n) }])
    if (method === 'POST') {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>
      state.writes.push({ path, body, reason: new Headers(init?.headers).get('X-Audit-Log-Reason') })
      const custom = state.respond?.(path, body)
      if (custom instanceof Response) return custom
      const id = String(next++)
      if (path.endsWith('/roles')) {
        for (const role of state.roles) if (role.position > 0) role.position++
        state.roles.push({ id, name: String(body.name), position: 1, permissions: String(body.permissions), managed: false })
        if (custom === 'throw-after-create') throw new TypeError('socket hang up')
        return Response.json({ id, name: body.name })
      }
      const name = body.type === 2 || body.type === 4 ? String(body.name) : String(body.name).toLowerCase().replace(/\s+/g, '-')
      state.channels.push({ id, name, type: Number(body.type), parent_id: (body.parent_id as string) ?? null, permission_overwrites: (body.permission_overwrites as unknown[]) ?? [] })
      if (custom === 'throw-after-create') throw new TypeError('socket hang up')
      return Response.json({ id, name })
    }
    if (path === `/guilds/${guildId}`) return Response.json({ id: guildId, owner_id: '1700000000000000099', features: [] })
    if (path === `/guilds/${guildId}/roles`) return Response.json(state.roles)
    if (path === `/guilds/${guildId}/channels`) return Response.json(state.channels)
    if (path === `/guilds/${guildId}/members/${viewerId}`) return Response.json({ roles: [viewerRole] })
    if (path === `/guilds/${guildId}/members/${botId}`) return Response.json({ roles: [prismRole] })
    return new Response(null, { status: 404 })
  }
  return { state, handler }
}

test('Server setup requires a session, the same origin, valid input and Manage Server', async t => {
  assert.equal((await GET(new NextRequest(origin + '/api/dashboard/server-setup?guildId=' + guildId))).status, 401)
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('No request may run for invalid input') })
  assert.equal((await POST(write({ action: 'plan', options: defaultOptions() }, 'o1', 'https://evil.test'))).status, 403)
  assert.equal((await POST(write({ action: 'plan', options: { ...defaultOptions(), templateId: 'x' } }, 'v1'))).status, 400)
  assert.equal((await POST(write({ action: 'start', options: defaultOptions(), fingerprint: 'deadbeef' }, 'v2'))).status, 400, 'confirm is required')
  assert.equal((await POST(write({ action: 'plan', options: { ...defaultOptions(), overrides: { 'ch:rules': '🛡️'.repeat(60) } } }, 'v3'))).status, 400)
  assert.equal((await POST(write({ action: 'continue', runId: 'not-a-uuid' }, 'v4'))).status, 400)
  assert.equal(fetchMock.mock.callCount(), 0)
  fetchMock.mock.restore()

  const missing = fakeDiscord({ guildPermissions: '0' })
  t.mock.method(globalThis, 'fetch', missing.handler)
  assert.equal((await POST(write({ action: 'plan', options: defaultOptions() }, 'v5'))).status, 403)
  assert.equal(missing.state.writes.length, 0)
})

test('a dry-run plan reports blocked items without writing to Discord', async t => {
  const discord = fakeDiscord({ botPermissions: permissionBit.MANAGE_CHANNELS | permissionBit.VIEW_CHANNEL | permissionBit.SEND_MESSAGES })
  t.mock.method(globalThis, 'fetch', discord.handler)
  const response = await POST(write({ action: 'plan', options: defaultOptions() }, 'p1'))
  assert.equal(response.status, 200)
  const { plan } = await response.json() as { plan: ReturnType<typeof buildPlan> }
  assert.equal(plan.canApply, false)
  assert.ok(plan.items.find(item => item.key === 'role:admin')!.blocked.includes('manage_roles'))
  assert.ok(plan.items.find(item => item.key === 'ch:rules')!.blocked.includes('read_only_permissions'))
  assert.equal(plan.items.find(item => item.key === 'ch:general')!.status, 'similar', 'Discord’s default #general needs a decision')
  assert.equal(discord.state.writes.length, 0)
})

// The batch runner against the fake guild, with an in-memory store instead of the database.
function memoryRun(items: RunItem[]): { run: Run; store: RunStore; statuses: string[] } {
  const run: Run = { id: '0f8fad5b-d9cb-469f-a165-70867728950e', guildId, actorId: viewerId, templateId: 'community', options: defaultOptions(),
    fingerprint: '00000000', status: 'running', createdAt: new Date().toISOString(), items }
  const statuses: string[] = []
  return { run, statuses, store: {
    updateItem: async (_, __, key, patch) => {
      const item = items.find(entry => entry.key === key)!
      item.status = patch.status
      if (patch.discordId) item.discordId = patch.discordId
      if (patch.actualName) item.actualName = patch.actualName
      item.error = patch.error ?? null
    },
    releaseRun: async (_, __, status) => { statuses.push(status); run.status = status },
  } }
}

async function contextFor(_discord?: ReturnType<typeof fakeDiscord>): Promise<SetupContext> {
  void _discord
  const { readSetupContext } = await import('../lib/server-setup/discord')
  return (await readSetupContext({ discordBotId: botId, discordBotToken: 'x' }, guildId, viewerId))!
}

function itemsFrom(plan: ReturnType<typeof buildPlan>): RunItem[] {
  return plan.items.map((item, position) => ({ key: item.key, position, kind: item.kind, parentKey: item.parentKey, plannedName: item.name,
    plainName: plainName(item.base, item.kind), action: item.action, status: item.action === 'skip' ? 'skipped' : 'pending',
    details: { discordType: item.discordType, readOnly: item.readOnly, color: item.color, permissions: item.permissions, existingId: item.existingId },
    discordId: item.action === 'reuse' ? item.existingId : null, actualName: null, error: null }))
}

test('a batch survives rate limits, failures and lost responses without creating anything twice', async t => {
  const discord = fakeDiscord()
  t.mock.method(globalThis, 'fetch', discord.handler)
  const bot = { discordBotId: botId, discordBotToken: 'x' }
  const config = { databaseUrl: 'unused' } as never
  const options = { ...defaultOptions(), decisions: { 'ch:general': 'create' } }
  const plan = buildPlan(options, (await contextFor(discord)).snapshot)
  assert.ok(plan.canApply)
  const { run, store, statuses } = memoryRun(itemsFrom(plan))

  // 1) A long rate limit hands control back to the browser with Retry-After.
  let calls = 0
  discord.state.respond = () => (++calls === 4 ? Response.json({ retry_after: 30 }, { status: 429 }) : null)
  const limited = await runBatch({ bot, config, guildId, actorId: viewerId, run, deadline: Date.now() + 10_000, context: await contextFor(discord), store })
  assert.equal(limited.status, 'running')
  assert.equal(limited.retryAfter, 30)
  assert.equal(run.items.filter(item => item.status === 'done').length, 3)

  // 2) A short rate limit is absorbed; a lost response is adopted later instead of re-created.
  calls = 0
  const slept: number[] = []
  discord.state.respond = () => (++calls === 1 ? Response.json({ retry_after: 0.5 }, { status: 429 }) : calls === 3 ? 'throw-after-create' : null)
  const lost = await runBatch({ bot, config, guildId, actorId: viewerId, run, deadline: Date.now() + 10_000, context: await contextFor(discord), store, sleep: async ms => { slept.push(ms) } })
  assert.deepEqual(slept, [500])
  assert.equal(lost.status, 'stopped')
  const stuck = run.items.find(item => item.status === 'in_progress')!
  assert.ok(stuck)

  // 3) Discord denies one channel: the run stops with a report, nothing is rolled back.
  calls = 0
  discord.state.respond = (path, body) => (path.endsWith('/channels') && body.name === run.items.find(item => item.key === 'ch:media')!.plannedName
    ? new Response(null, { status: 403 }) : null)
  const before = discord.state.writes.length
  const denied = await runBatch({ bot, config, guildId, actorId: viewerId, run, deadline: Date.now() + 10_000, context: await contextFor(discord), store })
  assert.equal(denied.status, 'stopped')
  assert.equal(run.items.find(item => item.key === 'ch:media')!.status, 'failed')
  assert.equal(stuck.status, 'done', 'the lost item was adopted')
  assert.equal(discord.state.writes.slice(before).filter(entry => entry.body.name === stuck.plannedName).length, 0, 'and not created again')

  // 4) Continue after the permission is fixed finishes the run.
  discord.state.respond = null
  const done = await runBatch({ bot, config, guildId, actorId: viewerId, run, deadline: Date.now() + 10_000, context: await contextFor(discord), store })
  assert.equal(done.status, 'completed')
  assert.ok(run.items.every(item => item.status === 'done'))
  assert.deepEqual(statuses, ['running', 'stopped', 'stopped', 'completed'])

  // Every created name is unique, every write has an audit reason, and no role has Administrator.
  assert.ok(discord.state.writes.every(entry => entry.reason?.startsWith('Prism%20Server%20setup')))
  for (const entry of discord.state.writes.filter(item => item.path.endsWith('/roles'))) {
    assert.equal(BigInt(String(entry.body.permissions)) & permissionBit.ADMINISTRATOR, 0n)
  }
  const ids = run.items.map(item => item.discordId)
  assert.equal(new Set(ids).size, ids.length)
  const rules = discord.state.channels.find(channel => channel.id === run.items.find(item => item.key === 'ch:rules')!.discordId)!
  assert.deepEqual((rules.permission_overwrites as { id: string }[]).map(entry => entry.id).sort(), [guildId, botId,
    run.items.find(item => item.key === 'role:admin')!.discordId, run.items.find(item => item.key === 'role:mod')!.discordId].sort())
  // Nothing pre-existing was renamed or deleted.
  assert.equal(discord.state.channels[0]!.name, 'general')

  // A second plan against the finished server creates nothing.
  const again = buildPlan(options, (await contextFor(discord)).snapshot)
  assert.equal(again.counts.create, 0)
})

test('a styled name Discord rejects falls back to the plain name and the returned name is kept', async t => {
  const discord = fakeDiscord()
  t.mock.method(globalThis, 'fetch', discord.handler)
  const plan = buildPlan({ ...defaultOptions(), templateId: 'gaming', decisions: { 'ch:general': 'create' } }, (await contextFor(discord)).snapshot)
  const { run, store } = memoryRun(itemsFrom(plan).slice(0, 5))
  const rules = run.items.find(item => item.kind === 'category')!
  discord.state.respond = (_, body) => (body.name === rules.plannedName ? Response.json({ code: 50035 }, { status: 400 }) : null)
  const result = await runBatch({ bot: { discordBotId: botId, discordBotToken: 'x' }, config: {} as never, guildId, actorId: viewerId, run,
    deadline: Date.now() + 10_000, context: await contextFor(discord), store })
  assert.equal(result.status, 'completed')
  assert.equal(rules.actualName, rules.plainName)
  assert.match(rules.error ?? '', /plain name/)
})

test('start, resume and cancel against a real database', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const discord = fakeDiscord()
  t.mock.method(globalThis, 'fetch', discord.handler)
  const options = { ...defaultOptions(), templateId: 'creator', decisions: { 'ch:general': 'skip' } }
  const planned = await (await POST(write({ action: 'plan', options }, 'd1'))).json() as { plan: ReturnType<typeof buildPlan> }
  assert.equal(planned.plan.canApply, true)

  const stale = await POST(write({ action: 'start', options, fingerprint: 'deadbeef', confirm: true }, 'd2'))
  assert.equal(stale.status, 409, 'a stale preview cannot be applied')

  let calls = 0
  discord.state.respond = () => (++calls === 6 ? Response.json({ retry_after: 20 }, { status: 429 }) : null)
  const started = await POST(write({ action: 'start', options, fingerprint: planned.plan.fingerprint, confirm: true }, 'd3'))
  assert.equal(started.status, 200)
  const first = await started.json() as { run: Run; result: { status: string; retryAfter: number } }
  assert.equal(first.result.status, 'running')
  assert.equal(first.result.retryAfter, 20)

  const second = await POST(write({ action: 'start', options, fingerprint: planned.plan.fingerprint, confirm: true }, 'd4'))
  assert.equal(second.status, 409, 'only one unfinished run per server')

  discord.state.respond = null
  const resumed = await (await POST(write({ action: 'continue', runId: first.run.id }, 'd5'))).json() as { run: Run; result: { status: string } }
  assert.equal(resumed.result.status, 'completed')
  assert.ok(resumed.run.items.every(item => item.status === 'done' || item.status === 'skipped'))
  const createdNames = discord.state.writes.filter(entry => entry.body.name).map(entry => String(entry.body.name))
  assert.equal(createdNames.length - 1, new Set(createdNames).size, 'only the rate-limited request was sent twice')

  const repeat = await (await POST(write({ action: 'continue', runId: first.run.id }, 'd6'))).json() as { result: { status: string } }
  assert.equal(repeat.result.status, 'completed')
  const cancelFinished = await POST(write({ action: 'cancel', runId: first.run.id }, 'd7'))
  assert.equal(cancelFinished.status, 409)

  const status = await (await GET(new NextRequest(origin + '/api/dashboard/server-setup?guildId=' + guildId, { headers: { Cookie: cookie('d8') } }))).json() as { run: Run }
  assert.equal(status.run.id, first.run.id)

  // A second template on the same server: cancel keeps what exists and skips the rest.
  const gaming = { ...defaultOptions(), templateId: 'gaming', styleId: 'clean', decisions: { 'ch:general': 'skip' } as Record<string, string> }
  const draft2 = await (await POST(write({ action: 'plan', options: gaming }, 'd9'))).json() as { plan: ReturnType<typeof buildPlan> }
  assert.ok(draft2.plan.counts.undecided > 0, 'channels from the first run are only suggested as matches')
  for (const item of draft2.plan.items) if (item.needsDecision) gaming.decisions[item.key] = 'create'
  const plan2 = await (await POST(write({ action: 'plan', options: gaming }, 'd9b'))).json() as { plan: ReturnType<typeof buildPlan> }
  assert.equal(plan2.plan.canApply, true)
  discord.state.respond = () => Response.json({ retry_after: 60 }, { status: 429 })
  const start2 = await POST(write({ action: "start", options: gaming, fingerprint: plan2.plan.fingerprint, confirm: true }, "d10"))
  const run2 = await start2.json() as { run: Run; error?: string }
  assert.equal(start2.status, 200, run2.error)
  const cancelled = await (await POST(write({ action: 'cancel', runId: run2.run.id }, 'd11'))).json() as { run: Run }
  assert.equal(cancelled.run.status, 'cancelled')
  assert.ok(cancelled.run.items.every(item => item.status === 'skipped' || item.status === 'done'))
})
