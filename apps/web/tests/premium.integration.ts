import assert from 'node:assert/strict'
import { test } from 'node:test'
import { limitsFor, premiumPrice, readPremium, trialDays } from '../lib/premium/plans'

test('Premium costs under 100 baht, the trial is 30 days, and free limits never shrink', () => {
  assert.ok(premiumPrice.monthly <= 100)
  assert.equal(trialDays, 30)
  assert.deepEqual(limitsFor(false), { liveAlerts: 5, goals: 3, timedRoles: 100 })
  for (const key of ['liveAlerts', 'goals', 'timedRoles'] as const) assert.ok(limitsFor(true)[key] > limitsFor(false)[key])
  const now = Date.parse('2026-12-10T00:00:00Z')
  assert.deepEqual(readPremium({ status: 'trial', expiresAt: '2026-12-20T00:00:00Z' }, now).status, 'trial')
  assert.equal(readPremium({ status: 'trial', expiresAt: '2026-12-01T00:00:00Z' }, now).active, false)
})

test('a server gets one trial, and Premium raises the live-alert limit in the database', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const { premiumStatus, startTrial } = await import('../lib/premium/server')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const config = { databaseUrl: url } as never
  const guild = '1990000000000000209'
  const sql = postgres(url, { max: 1 })
  const addAlert = (n: number) => sql`insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template)
    values (${guild}, 'tiktok', ${'acct' + n}, '1990000000000000210', false, '{}')`
  try {
    await sql`delete from prism.guilds where guild_id = ${guild}`
    assert.equal((await premiumStatus(config, guild)).status, 'none')
    await sql`insert into prism.guilds (guild_id, name) values (${guild}, 'Premium test')`
    for (let n = 0; n < 5; n++) await addAlert(n)
    await assert.rejects(addAlert(5), 'free servers stop at 5 accounts')
    const trial = await startTrial(config, guild, 'Premium test', '1990000000000000211')
    assert.equal(trial?.status, 'trial')
    assert.ok(Date.parse(trial!.expiresAt!) > Date.now() + 29 * 86_400_000)
    assert.equal(await startTrial(config, guild, 'Premium test', '1990000000000000211'), null, 'only one trial per server')
    await addAlert(5)
    await sql`update prism_community.premium set expires_at = now() - interval '1 day' where guild_id = ${guild}`
    assert.equal((await premiumStatus(config, guild)).status, 'expired')
    await assert.rejects(addAlert(6), 'the limit returns when Premium ends')
  } finally {
    await sql`delete from prism_notifications.external_rules where guild_id = ${guild}`
    await sql`delete from prism.guilds where guild_id = ${guild}`
    await sql.end()
  }
})
