import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { dashboardConfig } from '../lib/dashboard/config'
import { dashboardRequestId, parseDashboardMusic, parseMusicSnapshot, parsePlaylistChange } from '../lib/music/dashboard'
import { deletePlaylist, listPlaylists, runDashboardMusic, savePlaylist } from '../lib/music/dashboard-server'

// Set PRISM_TEST_DATABASE_URL to a disposable Postgres with prism.guilds and the music migrations to run the database tests.
const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1990000000000000002'
const viewer = '1990000000000000003'
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: '1990000000000000001', DISCORD_REDIRECT_URI: origin + '/api/auth/callback', DISCORD_BOT_TOKEN: 'fixture-bot',
  DISCORD_CLIENT_SECRET: 'fixture-secret', DASHBOARD_SESSION_SECRET: 'b8'.repeat(32),
  SUPABASE_DATABASE_URL: testDatabase ?? 'postgresql://fixture:test@127.0.0.1:1/fixture',
})

test('dashboard music requests and playlists are validated before anything is queued', () => {
  assert.deepEqual(parseDashboardMusic({ kind: 'control', action: 'skip' }), { action: 'skip', query: null, position: null })
  assert.deepEqual(parseDashboardMusic({ kind: 'control', action: 'play', query: '  lofi   beats ' }), { action: 'play', query: 'lofi beats', position: null })
  assert.deepEqual(parseDashboardMusic({ kind: 'control', action: 'playlist', playlistId: '7' }), { action: 'playlist', query: '7', position: null })
  assert.equal(parseDashboardMusic({ kind: 'control', action: 'skip', query: 'x' }), null)
  assert.equal(parseDashboardMusic({ kind: 'control', action: 'volume', position: 101 }), null)
  for (const position of [0, 50, 100]) assert.deepEqual(parseDashboardMusic({ kind: 'control', action: 'volume', position }), { action: 'volume', position, query: null })
  assert.equal(parseDashboardMusic({ kind: 'control', action: 'remove', position: 21 }), null)
  assert.deepEqual(parsePlaylistChange({ kind: 'save', id: null, name: ' Night ', tracks: ['a', ' b '] }), { kind: 'save', id: null, name: 'Night', tracks: ['a', 'b'] })
  assert.equal(parsePlaylistChange({ kind: 'save', id: null, name: 'x', tracks: Array(26).fill('a') }), null)
  assert.equal(parsePlaylistChange({ kind: 'save', id: null, name: 'x', tracks: ['', 'a'] }), null)
  assert.equal(parseMusicSnapshot('not json'), null)
  assert.match(dashboardRequestId(() => 0.5), /^[1-9][0-9]{18}$/)
})

test('a dashboard request waits for the worker and reads its queue snapshot', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.music_commands where guild_id = ${guildId}`
  const config = dashboardConfig()!
  const snapshot = { message: 'Skipped', current: { title: 'Song' }, paused: false, volume: 80, waiting: ['Next'], waitingCount: 1 }
  // A stand-in worker: claims the dashboard row and answers like the Music Worker does.
  const worker = (async () => {
    for (let tries = 0; tries < 40; tries++) {
      await new Promise(resolve => setTimeout(resolve, 50))
      const [row] = await sql<{ id: string; origin: string; command: string }[]>`
        update prism.music_commands set state = 'running' where guild_id = ${guildId} and state = 'pending' returning id, origin, command`
      if (row) {
        assert.equal(row.origin, 'dashboard')
        assert.equal(row.command, 'skip')
        await sql`update prism.music_commands set state = 'done', result = ${JSON.stringify(snapshot)}, playing = true where id = ${row.id}`
        return
      }
    }
  })()
  const result = await runDashboardMusic(config, guildId, viewer, 'en', { action: 'skip', query: null, position: null }, { timeoutMs: 3_000, stepMs: 50 })
  await worker
  assert.deepEqual(result, { state: 'done', snapshot })

  const offline = await runDashboardMusic(config, guildId, viewer, 'en', { action: 'queue', query: null, position: null }, { timeoutMs: 200, stepMs: 50 })
  assert.deepEqual(offline, { state: 'offline' })
  const [expired] = await sql<{ count: number }[]>`select count(*)::int from prism.music_commands where guild_id = ${guildId} and state = 'expired'`
  assert.equal(expired!.count, 1, 'an unclaimed request is expired so the worker never runs it late')
})

test('playlists are saved per server with unique names and a limit', { skip: !testDatabase && 'PRISM_TEST_DATABASE_URL is not set' }, async t => {
  const sql = postgres(testDatabase!, { max: 1 })
  t.after(() => sql.end())
  await sql`delete from prism.music_playlists where guild_id = ${guildId}`
  const config = dashboardConfig()!
  assert.equal(await savePlaylist(config, guildId, 'Music', viewer, null, 'Night', ['a', 'b']), 'saved')
  assert.equal(await savePlaylist(config, guildId, 'Music', viewer, null, 'Night', ['c']), 'duplicate')
  const [saved] = (await listPlaylists(config, guildId))!
  assert.deepEqual(saved!.tracks, ['a', 'b'])
  assert.equal(await savePlaylist(config, guildId, 'Music', viewer, saved!.id, 'Night', ['c']), 'saved')
  assert.deepEqual((await listPlaylists(config, guildId))![0]!.tracks, ['c'])
  await deletePlaylist(config, guildId, saved!.id)
  assert.equal((await listPlaylists(config, guildId))!.length, 0)
  assert.equal(await savePlaylist(config, guildId, 'Music', viewer, '999999', 'Gone', ['a']), 'missing')
})
