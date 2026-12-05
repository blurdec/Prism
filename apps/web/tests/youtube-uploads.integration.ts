import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { notificationBaseConfig } from '../lib/notifications/config'
import { enqueueExternalEvent, readExternalRules, saveExternalRule, UploadsUnavailableError } from '../lib/notifications/external-database'
import { uploadTemplate } from '../lib/notifications/external-delivery'
import { parseYouTubeUpload } from '../lib/notifications/youtube'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with the prism_notifications migrations to run the database tests.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const source = 'UC' + 'u'.repeat(22)
const guildId = '1980000000000000002'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1980000000000000001', DISCORD_BOT_TOKEN: 'fixture-bot',
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})
const template = { content: '{streamer} is live', title: '{title}', description: '{url}', color: '#a78bfa' }
const rule = (uploads: boolean, channelId = '1980000000000000010') => ({ guildId, platform: 'youtube' as const, source, channelId, enabled: true, template, uploads })

test('only a recent, finished upload from the channel becomes an upload alert', () => {
  const now = Date.now()
  const video = { id: 'abcdefghijk', snippet: { channelId: source, channelTitle: 'Prism', title: 'New video', liveBroadcastContent: 'none', publishedAt: new Date(now - 60_000).toISOString() } }
  assert.deepEqual(parseYouTubeUpload(video, source, now), { platform: 'youtube', source, streamId: 'up-abcdefghijk', streamer: 'Prism', title: 'New video', kind: 'upload' })
  assert.equal(parseYouTubeUpload({ ...video, liveStreamingDetails: {} }, source, now), null, 'streams and premieres are excluded')
  assert.equal(parseYouTubeUpload({ ...video, snippet: { ...video.snippet, liveBroadcastContent: 'upcoming' } }, source, now), null)
  assert.equal(parseYouTubeUpload(video, source, now + 3 * 60 * 60_000), null, 'the back catalogue is never announced')
  assert.equal(parseYouTubeUpload(video, 'UC' + 'z'.repeat(22), now), null)
  assert.equal(uploadTemplate('#123456').color, '#123456')
})

test('upload alerts reach only accounts with uploads on, and saving works before the migration', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  const base = notificationBaseConfig()!
  await sql`delete from prism_notifications.external_deliveries where guild_id = ${guildId}`
  await sql`delete from prism_notifications.external_rules where guild_id = ${guildId}`
  const [column] = await sql<{ exists: boolean }[]>`select exists (select 1 from information_schema.columns
    where table_schema = 'prism_notifications' and table_name = 'external_rules' and column_name = 'uploads')`
  if (!column!.exists) {
    assert.equal((await saveExternalRule(base, rule(false), false))?.uploads, false, 'everything else still saves')
    assert.equal((await readExternalRules(base, guildId, 'youtube'))[0]?.uploads, false)
    await assert.rejects(saveExternalRule(base, rule(true), false), UploadsUnavailableError)
    return
  }
  assert.equal((await saveExternalRule(base, rule(true), false))?.uploads, true)
  await sql`insert into prism.guilds (guild_id, name) values ('1980000000000000003', 'Other') on conflict do nothing`
  await saveExternalRule(base, { ...rule(false), guildId: '1980000000000000003' }, false)
  await enqueueExternalEvent(base, { platform: 'youtube', source, streamId: 'up-abcdefghijk', streamer: 'Prism', title: 'New', kind: 'upload' })
  const queued = await sql<{ guild_id: string }[]>`select guild_id from prism_notifications.external_deliveries where stream_id = 'up-abcdefghijk'`
  assert.deepEqual(queued.map(row => row.guild_id), [guildId])
  await sql`delete from prism_notifications.external_rules where guild_id = '1980000000000000003'`
})
