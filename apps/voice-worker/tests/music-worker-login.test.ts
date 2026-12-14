import assert from 'node:assert/strict'
import test from 'node:test'
import { countActivity } from '../src/activity.js'
import { sqlMusicQueueStore } from '../src/music-queue.js'

// The prism_music_worker login (migration 20261214000100) runs every statement the Music Worker sends, and nothing
// else. Needs PRISM_TEST_DATABASE_URL: a test database with tests/fixtures/prism-core.sql and every migration applied.
test('the Music Worker login can run the music queue and count activity, and is refused elsewhere', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async () => {
  const { default: postgres } = await import('postgres')
  const adminUrl = process.env.PRISM_TEST_DATABASE_URL!
  const admin = postgres(adminUrl, { max: 1, prepare: false, onnotice: () => {} })
  const guild = '1500000000000000777', user = '1500000000000000778', request = '1500000000000000779'
  const password = 'music-worker-test-' + Date.now()
  const workerUrl = new URL(adminUrl)
  workerUrl.username = 'prism_music_worker'
  workerUrl.password = password
  const worker = postgres(workerUrl.toString(), { max: 1, prepare: false, onnotice: () => {} })
  try {
    await admin.unsafe(`alter role prism_music_worker with login password '${password}'`)
    await admin`insert into prism.guilds (guild_id) values (${guild}) on conflict do nothing`
    await admin`delete from prism.music_commands where id = ${request}`
    await admin`insert into prism.music_commands (id, guild_id, user_id, command, locale, origin) values (${request}, ${guild}, ${user}, 'queue', 'en', 'dashboard')`
    const [playlist] = await admin<{ id: string }[]>`
      insert into prism.music_playlists (guild_id, name, tracks, created_by) values (${guild}, 'Test', ${admin.json(['lofi'])}, ${user}) returning id::text`

    const store = sqlMusicQueueStore(worker)
    const claimed = await store.claim([guild])
    assert.deepEqual(claimed.map(row => row.id), [request], 'claims the pending request')
    await store.finish(request, { text: '{"message":"ok"}', playing: false })
    const [done] = await admin<{ state: string; result: string }[]>`select state, result from prism.music_commands where id = ${request}`
    assert.deepEqual(done, { state: 'done', result: '{"message":"ok"}' })
    assert.deepEqual(await store.playlist(guild, playlist!.id), ['lofi'])
    await store.prune()

    await countActivity(worker, guild, 'music', [user])
    await countActivity(worker, guild, 'music', [user])
    const [counted] = await admin<{ amount: number }[]>`select amount from prism_community.activity_daily where guild_id = ${guild} and user_id = ${user} and kind = 'music'`
    assert.equal(counted?.amount, 2, 'counts and adds up')

    const refused = (query: Promise<unknown>) => assert.rejects(query, (error: { code?: string }) => error.code === '42501')
    await refused(worker`insert into prism.music_commands (id, guild_id, user_id, command) values ('1500000000000000780', ${guild}, ${user}, 'skip')`)
    await refused(worker`update prism.guilds set name = 'x' where guild_id = ${guild}`)
    await refused(worker`delete from prism.music_playlists where guild_id = ${guild}`)
    await refused(worker`select count(*) from prism.audit_logs`)
  } finally {
    await worker.end({ timeout: 1 })
    await admin`delete from prism_community.activity_daily where guild_id = ${guild}`.catch(() => {})
    await admin`delete from prism.music_playlists where guild_id = ${guild}`.catch(() => {})
    await admin`delete from prism.music_commands where id = ${request}`.catch(() => {})
    await admin`delete from prism.guilds where guild_id = ${guild}`.catch(() => {})
    await admin.unsafe('alter role prism_music_worker with nologin password null').catch(() => {})
    await admin.end({ timeout: 1 })
  }
})
