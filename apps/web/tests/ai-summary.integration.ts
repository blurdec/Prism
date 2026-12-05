import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NextRequest } from 'next/server.js'
import postgres from 'postgres'
import { POST as summarise } from '../app/api/dashboard/summary/route'
import { readSummarySignals, summaryCooldown, writeSummary } from '../lib/community/ai-summary-server'
import { dashboardConfig } from '../lib/dashboard/config'
import { database } from '../lib/dashboard/database'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, nowSeconds, seal } from '../lib/dashboard/session'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1980000000000000002'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1980000000000000001', DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'c3'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})

test('the summary route needs a signed-in session from this site before anything runs', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => { throw new Error('Unexpected request') })
  const post = (headers: Record<string, string>) => summarise(new NextRequest(origin + '/api/dashboard/summary', {
    method: 'POST', body: JSON.stringify({ guildId, changes: { locale: 'th' } }), headers: { 'Content-Type': 'application/json', ...headers } }))
  assert.equal((await post({ Origin: origin })).status, 401)
  const auth = discordOAuthConfig()!
  const cookie = cookieName(auth, 'session') + '=' + seal(auth, 'session', { accessToken: 'a', expiresAt: nowSeconds() + 600 })
  assert.equal((await post({ Origin: 'https://example.test', Cookie: cookie })).status, 403)
  assert.equal(fetchMock.mock.callCount(), 0)
})

test('signals are totals only, quiet servers skip the model, and the cooldown follows the audit log', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  const config = dashboardConfig()!
  await sql`delete from prism.audit_logs where guild_id = ${guildId}`
  await sql`delete from prism_greetings.member_activity where guild_id = ${guildId}`
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, 'Summary') on conflict (guild_id) do nothing`

  let calls = 0
  const fake = (async () => { calls++; return { text: '- สมาชิกใหม่ 2 คน\nขั้นถัดไป: ต้อนรับสมาชิก' } }) as never
  const quiet = await writeSummary(config, guildId, 'th', fake)
  assert.equal(quiet.generated, false)
  assert.equal(calls, 0, 'no model call without activity')

  for (const [index, kind] of (['join', 'join', 'leave'] as const).entries())
    await sql`insert into prism_greetings.member_activity (guild_id, event_key, kind, member_count) values (${guildId}, ${String(index).repeat(64)}, ${kind}, ${40 + index})`
  const signals = await readSummarySignals(database(config), guildId)
  assert.deepEqual(signals.members, { joined: 2, left: 1, total: 42 })
  const written = await writeSummary(config, guildId, 'th', fake)
  assert.equal(written.generated, true)
  assert.equal(calls, 1)

  assert.equal(await summaryCooldown(database(config), guildId), null)
  await sql`insert into prism.audit_logs (guild_id, actor_id, event_type, details) values (${guildId}, '1980000000000000003', 'ai.summary_generated', '{}')`
  const wait = await summaryCooldown(database(config), guildId)
  assert.ok(wait !== null && wait > 0 && wait <= 300)
})
