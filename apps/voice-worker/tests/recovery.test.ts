import assert from 'node:assert/strict'
import test from 'node:test'
import { recoverablePool, relayEvent } from '../src/recovery.js'

const closed = Object.assign(new Error('sleep'), { code: 'CONNECTION_CLOSED' })
test('wake: overlapping failures retire once, next poll connects without replaying claims', async () => {
  let opens = 0, ends = 0, claims = 0
  const db = recoverablePool(() => ({ id: ++opens, async end() { ends++ } }))
  const claim = () => db.run(async () => { claims++; throw closed })
  await Promise.all([assert.rejects(claim(), closed), assert.rejects(claim(), closed)])
  assert.deepEqual([claims, ends], [2, 1])
  assert.equal(await db.run(async sql => sql.id), 2)
  await assert.rejects(db.run(async () => { throw new Error('syntax') }, true), /syntax/)
  assert.equal(ends, 1)
  await db.end()
  await assert.rejects(db.run(async () => true), /stopped/)
  assert.equal(opens, 2)
})
test('safe reply writes reconnect once and stop on persistent outage', async () => {
  let opens = 0
  const db = recoverablePool(() => ({ id: ++opens, async end() {} }))
  assert.equal(await db.run(async sql => { if (sql.id === 1) throw closed; return sql.id }, true), 2)
  await assert.rejects(db.run(async () => { throw closed }, true), closed)
  assert.equal(opens, 3)
})
test('members reconnects after transport or relay outage, never retries auth errors', async () => {
  for (const first of [0, 502, 503, 401]) {
    let calls = 0
    const answer = await relayEvent(async () => {
      if (++calls === 1 && !first) throw closed
      return new Response(null, { status: calls === 1 ? first : 200 })
    }, 0)
    assert.equal(answer?.status, first === 401 ? 401 : 200)
    assert.equal(calls, first === 401 ? 1 : 2)
  }
})

test('real Postgres backend loss recovers in the same process', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const admin = postgres(url, { max: 1, prepare: false })
  const db = recoverablePool(() => postgres(url, { max: 1, prepare: false, query_timeout: 5 }))
  try {
    const pid = () => db.run(async sql => (await sql`select pg_backend_pid() as pid`)[0]!.pid, true)
    const initial = await pid()
    const pending = db.run(async sql => sql`select pg_sleep(2)`)
    const failed = assert.rejects(pending, (error: { code: string }) => ['57P01', 'CONNECTION_CLOSED', 'ECONNRESET'].includes(error.code))
    await admin`select pg_sleep(0.1)`
    await admin`select pg_terminate_backend(${initial})`
    await failed
    assert.notEqual(await pid(), initial)
  } finally { await db.end(); await admin.end() }
})

test('a sleep gap replaces stale sockets before the first claim without replaying it', async () => {
  let now = 0, opens = 0, ends = 0, claims = 0
  const db = recoverablePool(() => ({ id: ++opens, async end() { ends++ } }), () => now)
  const claim = () => db.run(async pool => { claims++; return pool.id })
  assert.equal(await claim(), 1)
  now += 1500
  assert.equal(await claim(), 1)
  now += 60_000
  assert.deepEqual(await Promise.all([claim(), claim()]), [2, 2])
  assert.deepEqual([opens, ends, claims], [2, 1, 4])
  await db.end()
})
