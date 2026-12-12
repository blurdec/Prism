import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
if (testDatabase) Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1980000000000000001',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret',
  DASHBOARD_SESSION_SECRET: 'b2'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase,
  PRISM_MEMBER_EVENTS_TOKEN: 'scheduler-relay-token'.repeat(2),
})

test('pg_cron’s secret from the database runs the timed jobs and is recorded for readiness', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  t.mock.method(globalThis, 'fetch', async () => { throw new Error('No Discord request is expected') })
  const { POST: tick } = await import('../app/api/webhooks/community-tick/route')
  const { getDatabaseSchedulerState } = await import('../lib/community/database-scheduler')
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  const call = (token: string) => tick(new Request(origin + '/api/webhooks/community-tick', {
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' }, body: '{}',
  }))

  // The migration made one row with a 64-character hex secret.
  const [row] = await sql<{ secret: string }[]>`select secret from prism_status.scheduler where singleton`
  assert.match(row!.secret, /^[0-9a-f]{64}$/)
  await sql`update prism_status.scheduler set last_called_at = null where singleton`
  assert.equal(await getDatabaseSchedulerState(), 'stale', 'never called yet')

  const other = row!.secret.replace(/^./, c => c === 'a' ? 'b' : 'a')
  assert.equal((await call(other)).status, 401, 'one wrong character is refused')
  assert.equal((await call(row!.secret.toUpperCase())).status, 401, 'only the exact secret')
  const [untouched] = await sql`select last_called_at from prism_status.scheduler where singleton`
  assert.equal(untouched!.last_called_at, null, 'a refused call is not recorded')

  const accepted = await call(row!.secret)
  assert.notEqual(accepted.status, 401)
  assert.notEqual(accepted.status, 503)
  assert.equal(await getDatabaseSchedulerState(), 'running')

  await sql`update prism_status.scheduler set last_called_at = statement_timestamp() - interval '4 minutes' where singleton`
  assert.equal(await getDatabaseSchedulerState(), 'stale')

  // No row (a database before the migration): readiness asks for a redeploy. The row comes back with the same secret.
  await sql`delete from prism_status.scheduler`
  try {
    assert.equal(await getDatabaseSchedulerState(), 'missing')
    assert.equal((await call(row!.secret)).status, 401)
  } finally {
    await sql`insert into prism_status.scheduler (singleton, secret) values (true, ${row!.secret})`
  }
})
