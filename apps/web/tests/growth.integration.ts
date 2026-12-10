import assert from 'node:assert/strict'
import { test } from 'node:test'

test('install sources are kept once per server and votes give a 12-hour window', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const { installsBySource, recordInstall, recordVote, votedRecently } = await import('../lib/growth/server')
  const url = process.env.PRISM_TEST_DATABASE_URL!
  const config = { databaseUrl: url } as never
  const sql = postgres(url, { max: 1 })
  const guild = '1990000000000000409'
  const user = '1990000000000000411'
  try {
    await sql`delete from prism.install_sources where guild_id = ${guild}`
    await sql`delete from prism_community.bot_votes where user_id = ${user}`
    await recordInstall(config, guild, 'tiktok', user)
    await recordInstall(config, guild, 'topgg', user)
    assert.ok((await installsBySource(config)).some(row => row.source === 'tiktok'), 'the first source wins')
    assert.equal(await votedRecently(config, user), false)
    await recordVote(config, { userId: user, weekend: false, test: false })
    assert.equal(await votedRecently(config, user), true)
    await sql`update prism_community.bot_votes set voted_at = now() - interval '13 hours' where user_id = ${user}`
    assert.equal(await votedRecently(config, user), false)
  } finally {
    await sql`delete from prism.install_sources where guild_id = ${guild}`
    await sql`delete from prism_community.bot_votes where user_id = ${user}`
    await sql.end()
  }
})
