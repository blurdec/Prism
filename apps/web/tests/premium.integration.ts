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

test('PromptPay orders: unique amounts, slip review, and approval extends Premium', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  process.env.PRISM_PROMPTPAY_ID = '0812345678'
  const { attachSlip, createOrder, openOrder, ordersToReview, qrFor, readSlip, reviewOrder } = await import('../lib/premium/orders')
  const { premiumStatus } = await import('../lib/premium/server')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const config = { databaseUrl: url } as never
  const guild = '1990000000000000309'
  const sql = postgres(url, { max: 1 })
  const png = 'data:image/png;base64,' + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]).toString('base64')
  try {
    await sql`delete from prism.guilds where guild_id = ${guild}`
    assert.equal(readSlip('data:image/png;base64,' + Buffer.from('not a png').toString('base64')), null, 'checks the image bytes')
    const made = (result: Awaited<ReturnType<typeof createOrder>>) => { assert.ok('order' in result && result.order); return result as { order: NonNullable<(typeof result & { order?: unknown })['order']> } }
    const first = made(await createOrder(config, guild, 'Pay test', '1990000000000000311', 'monthly'))
    const amount = first.order.amountSatang
    assert.ok(amount > 7900 && amount < 8000, 'plan price plus 1–99 satang')
    assert.match((await qrFor(amount))!.payload, new RegExp(`54${String((amount / 100).toFixed(2).length).padStart(2, '0')}${(amount / 100).toFixed(2).replace('.', '\\.')}`))
    const second = made(await createOrder(config, guild, 'Pay test', '1990000000000000311', 'yearly'))
    assert.ok(second.order.amountSatang !== amount)
    assert.deepEqual(await createOrder(config, guild, 'Pay test', '1990000000000000311', 'monthly'), { error: 'open' }, 'two open orders at most')

    const slipped = await attachSlip(config, guild, first.order.id, readSlip(png)!)
    assert.equal(slipped?.status, 'review')
    assert.equal(await attachSlip(config, '1990000000000000399', second.order.id, readSlip(png)!), null, 'another server cannot attach')
    const queue = await ordersToReview(config)
    assert.ok(queue.some(item => item.id === first.order.id && item.slip?.startsWith('data:image/png;base64,')))

    const approved = await reviewOrder(config, first.order.id, '1990000000000000312', true, null)
    assert.ok(Date.parse(approved!.expiresAt!) > Date.now() + 29 * 86_400_000)
    assert.equal((await premiumStatus(config, guild)).status, 'active')
    assert.equal(await reviewOrder(config, first.order.id, '1990000000000000312', true, null), null, 'reviewed once')
    const [erased] = await sql`select slip from prism_community.premium_orders where id = ${first.order.id}`
    assert.equal(erased?.slip, null, 'the slip image is erased on review')
    assert.equal((await openOrder(config, guild))?.id, second.order.id)
  } finally {
    await sql`delete from prism.guilds where guild_id = ${guild}`
    await sql.end()
  }
})
