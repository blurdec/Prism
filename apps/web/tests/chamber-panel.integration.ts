import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { attachChamber, readChamber, reserveChamber, transferChamber } from '../lib/community/tools-db'
import type { DashboardConfig } from '../lib/dashboard/config'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const guildId = '1980000000000000001'
const [ari, mint, nok] = ['1980000000000000002', '1980000000000000003', '1980000000000000004']
const config = { databaseUrl: testDatabase } as unknown as DashboardConfig

test('a Chamber moves to a new owner only when they have no Chamber of their own', { skip: !testDatabase }, async () => {
  const sql = postgres(testDatabase!, { max: 1 })
  try {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    const first = await reserveChamber(config, guildId, 'Chamber test', ari)
    const second = await reserveChamber(config, guildId, 'Chamber test', nok)
    assert.ok(first?.created && second?.created)
    await attachChamber(config, first.chamber.id, '1980000000000000010')

    assert.equal(await transferChamber(config, guildId, first.chamber.id, nok), false, 'nok already owns a Chamber')
    assert.equal(await transferChamber(config, guildId, first.chamber.id, mint), true)
    const moved = await readChamber(config, guildId, { channelId: '1980000000000000010' })
    assert.equal(moved?.ownerId, mint)
    assert.equal(await readChamber(config, guildId, { ownerId: ari }), null)
    assert.equal(await transferChamber(config, '1980000000000000099', first.chamber.id, ari), false, 'another server cannot move it')
  } finally {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    await sql.end()
  }
})
