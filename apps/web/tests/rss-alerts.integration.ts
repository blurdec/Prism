import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { notificationBaseConfig } from '../lib/notifications/config'
import { claimExternalDeliveries, enqueueExternalEvent, saveExternalRule } from '../lib/notifications/external-database'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const guildId = '1980000000000000042'
const source = 'https://example.com/prism-feed.xml'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1980000000000000001', DISCORD_BOT_TOKEN: 'fixture-bot',
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})

test('an RSS rule schedules its feed and queued items keep their own link', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  const base = notificationBaseConfig()!
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, 'RSS') on conflict do nothing`
  await sql`delete from prism_notifications.external_deliveries where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  const template = { content: '{streamer}', title: '{title}', description: '{url}', color: '#a78bfa' }
  const saved = await saveExternalRule(base, { guildId, platform: 'rss', source, channelId: '1980000000000000043', enabled: true, template, uploads: false }, false)
  assert.equal(saved?.source, source)
  const [scheduled] = await sql`select seen_until from prism_notifications.feed_sources where source = ${source}`
  assert.ok(scheduled, 'saving schedules the feed')
  await assert.rejects(sql`insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template)
    values (${guildId}, 'rss', 'http://example.com/x', '1980000000000000043', true, '{}')`, 'only https feeds are stored')

  await enqueueExternalEvent(base, { platform: 'rss', source, streamId: 'a'.repeat(43), streamer: 'Prism Blog', title: 'Hello', url: 'https://example.com/hello' })
  await enqueueExternalEvent(base, { platform: 'rss', source, streamId: 'a'.repeat(43), streamer: 'Prism Blog', title: 'Hello', url: 'https://example.com/hello' })
  const claimed = (await claimExternalDeliveries(base, 50)).filter(row => row.guildId === guildId)
  assert.equal(claimed.length, 1, 'the same item is queued once')
  assert.equal(claimed[0]!.url, 'https://example.com/hello')
  await sql`delete from prism_notifications.external_deliveries where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  await sql`delete from prism_notifications.feed_sources where source = ${source}`
})
