import assert from 'node:assert/strict'
import test from 'node:test'
import { readMusicQueueUrl } from '../src/commands.js'
import { text } from '../src/music-copy.js'
import { createQueueHealth, dashboardReply, readQueuedRow, startMusicQueue, type MusicQueueStore, type QueuedRow, type Reply } from '../src/music-queue.js'

const row = (extra: Partial<QueuedRow>): QueuedRow => ({
  id: '223456789012345678', guild_id: '123456789012345678', user_id: '323456789012345678', command: 'queue', query: null, position: null, locale: 'th', ...extra,
})

test('queued rows become playback commands, and unknown rows are refused', () => {
  assert.deepEqual(readQueuedRow(row({ command: 'play', query: ' lofi ' }))?.command, { type: 'play', query: 'lofi' })
  assert.deepEqual(readQueuedRow(row({ command: 'remove', position: 3 }))?.command, { type: 'remove', position: 3 })
  assert.equal(readQueuedRow(row({ command: 'skip', locale: 'en' }))?.locale, 'en')
  assert.equal(readQueuedRow(row({ command: 'skip', locale: 'xx' }))?.locale, 'th')
  assert.equal(readQueuedRow(row({ command: 'play', query: null })), null)
  assert.equal(readQueuedRow(row({ command: 'remove', position: 21 })), null)
  assert.equal(readQueuedRow(row({ command: 'ping' })), null)
})

test('dashboard rows are remote, may carry a playlist, and never a panel reference', () => {
  const dashboard = (extra: Partial<QueuedRow>) => readQueuedRow(row({ origin: 'dashboard', ...extra }))
  assert.equal(dashboard({ command: 'skip' })?.remote, true)
  assert.equal(readQueuedRow(row({ command: 'skip' }))?.remote, undefined, 'Discord rows keep the voice-channel rule')
  assert.deepEqual(dashboard({ command: 'playlist', query: '42' })?.command, { type: 'playlist', playlistId: '42' })
  assert.equal(dashboard({ command: 'playlist', query: 'x' }), null)
  assert.equal(dashboard({ command: 'pause', query: '00000000-0000-0000-0000-000000000000:123456789012345678:123456789012345678' }), null)
  assert.deepEqual(dashboard({ command: 'volume', position: 50 })?.command, { type: 'volume', value: 50, exact: true })
  assert.equal(dashboard({ command: 'volume', position: -1 }), null)
  assert.equal(readQueuedRow(row({ command: 'playlist', query: '42' })), null, 'playlists come only from the dashboard')
})

test('music replies are Thai by default with English for en, and fill values', () => {
  assert.equal(text('th', 'nowPlaying', { title: 'Song' }), 'กำลังเล่น: Song')
  assert.equal(text('en', 'nowPlaying', { title: 'Song' }), 'Now playing: Song')
  assert.equal(text('en', 'nowPlaying', { title: '{count}' }), 'Now playing: {count}')
})

test('PRISM_MUSIC_DATABASE_URL is optional but must be a postgres URL with a password', () => {
  assert.throws(() => readMusicQueueUrl({}), /PRISM_MUSIC_DATABASE_URL/)
  assert.match(readMusicQueueUrl({ PRISM_MUSIC_DATABASE_URL: 'postgresql://user:secret@db.example.com:6543/postgres' }), /^postgresql:/)
  for (const bad of ['https://db.example.com', 'postgres://user@db.example.com/postgres', 'not a url']) {
    assert.throws(() => readMusicQueueUrl({ PRISM_MUSIC_DATABASE_URL: bad }), (error: Error) => !error.message.includes(bad))
  }
})

function fakeStore(rows: QueuedRow[]) {
  const finished: [string, Reply][] = []
  const claims: string[][] = []
  let prunes = 0
  const store: MusicQueueStore = {
    async claim(guildIds) { claims.push(guildIds); return rows.splice(0) },
    async finish(id, reply) { finished.push([id, reply]) },
    async prune() { prunes++ },
    async playlist() { return null },
  }
  return { store, finished, claims, prunes: () => prunes }
}

test('the poller runs claimed requests for its servers and writes each reply back', async () => {
  const fake = fakeStore([row({ command: 'skip' }), row({ id: '423456789012345678', command: 'ping' })])
  const ran: string[] = []
  const queue = startMusicQueue({
    store: fake.store, guildIds: () => ['123456789012345678'], intervalMs: 60_000,
    run: async request => { ran.push(request.command.type); return { text: 'ok', playing: true } },
    failed: locale => text(locale, 'failed'), onError: () => assert.fail('no errors expected'),
  })
  await queue.tick()
  queue.stop()
  assert.deepEqual(fake.claims, [['123456789012345678']])
  assert.deepEqual(ran, ['skip'])
  assert.deepEqual(fake.finished.sort(([a], [b]) => a.localeCompare(b)), [
    ['223456789012345678', { text: 'ok', playing: true }],
    ['423456789012345678', { text: 'ทำคำสั่งเพลงไม่สำเร็จ', playing: false }],
  ])
  assert.equal(fake.prunes(), 1)
})

test('a failing command still gets a reply, and a failing claim is logged without stopping the poller', async () => {
  const fake = fakeStore([row({ command: 'pause', locale: 'en' })])
  const errors: string[] = []
  const queue = startMusicQueue({
    store: fake.store, guildIds: () => ['123456789012345678'], intervalMs: 60_000,
    run: async () => { throw new Error('voice failed') }, failed: locale => text(locale, 'failed'), onError: stage => errors.push(stage),
  })
  await queue.tick()
  assert.deepEqual(fake.finished, [['223456789012345678', { text: 'Could not complete the music command.', playing: false }]])
  fake.store.claim = async () => { throw new Error('database down') }
  await queue.tick()
  queue.stop()
  assert.deepEqual(errors, ['claim'])
})

test('/volume sets any level and /join is accepted only from Discord', () => {
  assert.deepEqual(readQueuedRow(row({ command: 'volume', position: 35 }))?.command, { type: 'volume', value: 35, exact: true })
  assert.equal(readQueuedRow(row({ command: 'volume', position: 101 })), null)
  assert.deepEqual(readQueuedRow(row({ command: 'join' }))?.command, { type: 'join' })
  assert.equal(readQueuedRow(row({ command: 'join', origin: 'dashboard' })), null)
})

test('long and escaped track names keep dashboard replies valid JSON', () => {
  const title = '"'.repeat(80)
  const reply = dashboardReply('a'.repeat(1900), { current: { title }, waiting: Array(10).fill(title), waitingCount: 20, paused: false, volume: 0 })
  assert.ok(reply.length <= 2000)
  assert.equal(JSON.parse(reply).waitingCount, 20)
  assert.equal(JSON.parse(reply).volume, 0)
})

test('worker shares transaction pooling with web and leaves direct databases alone', () => {
  for (const [host, port] of [['test.pooler.supabase.com:5432', '6543'], ['test.pooler.supabase.com', '6543'], ['localhost:5432', '5432'], ['test.pooler.supabase.com:5433', '5433']] as const) {
    const url = new URL(readMusicQueueUrl({ PRISM_MUSIC_DATABASE_URL: 'postgresql://app:fixture@' + host + '/postgres' }))
    assert.equal(url.port, port)
  }
})

test('queue health turns failing after three failed polls in a row and reports only a safe error code', () => {
  const health = createQueueHealth()
  assert.deepEqual(health.report(), { state: 'ok' })
  const wrongPassword = Object.assign(new Error('password authentication failed for user "postgres" postgres://u:secret@h/db'), { code: '28P01' })
  health.failed(wrongPassword)
  health.failed(wrongPassword)
  assert.deepEqual(health.report(), { state: 'ok' }, 'two failures can be a dropped connection')
  health.failed(wrongPassword)
  assert.deepEqual(health.report(), { state: 'failing', code: '28P01' })
  assert.ok(!JSON.stringify(health.report()).includes('secret'), 'the message never leaves the worker')
  health.ok()
  assert.deepEqual(health.report(), { state: 'ok' }, 'one good poll clears it')
  for (let i = 0; i < 3; i++) health.failed(Object.assign(new Error('x'), { code: 'not a code; drop table' }))
  assert.deepEqual(health.report(), { state: 'failing' }, 'an odd code is left out')
  for (let i = 0; i < 3; i++) health.failed('plain string')
  assert.deepEqual(health.report(), { state: 'failing' })
})
