import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { Player, type Connection, type Node } from 'shoukaku'
import { readCatalog } from '../src/catalog.js'
import { parseCommand, readWorkerConfig } from '../src/commands.js'
import { MusicQueue } from '../src/queue.js'
import { supportsDAVE, trackHasRequest } from '../src/lavalink.js'

const guildId = '123456789012345678'

test('only stable Lavalink v4 releases with supported DAVE behavior pass version validation', () => {
  for (const compatible of ['4.2.2', '4.2.10', '4.3.0']) assert.equal(supportsDAVE(compatible), true)
  for (const incompatible of ['4.2.1', '4.1.2', '4.2.2-SNAPSHOT', '3.7.12', '5.0.0']) assert.equal(supportsDAVE(incompatible), false)
})

test('Shoukaku forwards Discord voice channel ID and session for Lavalink DAVE', async () => {
  let update: unknown
  const node = { rest: { async updatePlayer(value: unknown) { update = value } } } as unknown as Node
  const player = new Player(guildId, node)
  const connection = {
    channelId: '123456789012345679', sessionId: 'fixture-session',
    serverUpdate: { token: 'fixture-token', endpoint: 'fixture.discord.media' },
  } as Connection
  await player.sendServerUpdate(connection)
  assert.deepEqual(update, {
    guildId,
    playerOptions: { voice: {
      token: 'fixture-token', endpoint: 'fixture.discord.media',
      sessionId: 'fixture-session', channelId: '123456789012345679',
    } },
  })
})

test('terminal events only advance their exact queued request', () => {
  assert.equal(trackHasRequest({ userData: { prismRequestId: 'first' } }, 'first'), true)
  assert.equal(trackHasRequest({ userData: { prismRequestId: 'previous' } }, 'first'), false)
  assert.equal(trackHasRequest({ userData: null }, 'first'), false)
  assert.equal(trackHasRequest({}, 'first'), false)
})

test('only scoped commands and safe catalog IDs are accepted', () => {
  assert.deepEqual(parseCommand('  !prism   play  first-song ', '!prism'), { type: 'play', query: 'first-song' })
  assert.deepEqual(parseCommand('!prism queue', '!prism'), { type: 'queue' })
  assert.deepEqual(parseCommand('!prism remove 2', '!prism'), { type: 'remove', position: 2 })
  assert.deepEqual(parseCommand('!prism shuffle', '!prism'), { type: 'shuffle' })
  assert.deepEqual(parseCommand('!prism clear', '!prism'), { type: 'clear' })
  assert.deepEqual(parseCommand('!prism remove 0', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism remove 21', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism remove 2 extra', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism', '!prism'), { type: 'help' })
  assert.deepEqual(parseCommand('!prism skip extra', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism play เพลง ทดสอบ', '!prism'), { type: 'play', query: 'เพลง ทดสอบ' })
  assert.deepEqual(parseCommand('!prism play ytsearch:unsupported', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism play https://example.invalid/track.ogg', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism play ../../track', '!prism'), { type: 'invalid' })
  assert.equal(parseCommand('!prismatic play first-song', '!prism'), null)
  assert.equal(parseCommand('Hello', '!prism'), null)
})

test('worker requires a bounded guild allowlist and a private Lavalink origin', () => {
  const env = { DISCORD_BOT_TOKEN: 'fixture', PRISM_MUSIC_GUILD_IDS: guildId, LAVALINK_URL: 'http://lavalink:2333', LAVALINK_PASSWORD: 'fixture-long-password' }
  assert.equal(readWorkerConfig(env).prefix, '!prism')
  assert.deepEqual([...readWorkerConfig(env).guildIds], [guildId])
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_GUILD_IDS: 'unknown-id' }))
  assert.equal(readWorkerConfig(env).catalogPath, undefined)
  assert.throws(() => readWorkerConfig({ ...env, LAVALINK_URL: 'http://lavalink:2333/v4' }))
  assert.throws(() => readWorkerConfig({ ...env, LAVALINK_PASSWORD: 'short' }))
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_PREFIX: 'bad prefix' }))
})

test('queue remains FIFO and caps waiting tracks', () => {
  const queue = new MusicQueue()
  const make = (i: number) => ({ track: { title: 'Track', encoded: 'fixture-audio' }, requestedBy: 'fixture', id: String(i) })
  for (let i = 0; i < 20; i++) assert.ok(queue.add(make(i)))
  assert.equal(queue.add(make(20)), false)
  assert.equal(queue.waiting.length, 20)
  for (let i = 0; i < 20; i++) assert.deepEqual(queue.next(), make(i))
  assert.equal(queue.next(), null)
  assert.equal(queue.current, null)
})

test('queue can remove one waiting track without disturbing the current track', () => {
  const queue = new MusicQueue()
  const make = (i: number) => ({ track: { title: `Track ${i}`, encoded: `audio-${i}` }, requestedBy: `user-${i}`, id: String(i) })
  queue.add(make(0))
  queue.add(make(1))
  queue.add(make(2))
  assert.deepEqual(queue.next(), make(0))
  assert.deepEqual(queue.remove(2), make(2))
  assert.deepEqual(queue.current, make(0))
  assert.deepEqual(queue.waiting, [make(1)])
  assert.equal(queue.remove(2), null)
  assert.equal(queue.remove(0), null)
})

test('queue shuffle and clear only affect waiting tracks', () => {
  const queue = new MusicQueue()
  const make = (i: number) => ({ track: { title: `Track ${i}`, encoded: `audio-${i}` }, requestedBy: 'fixture', id: String(i) })
  queue.add(make(0))
  queue.add(make(1))
  queue.add(make(2))
  assert.deepEqual(queue.next(), make(0))
  assert.equal(queue.shuffle(), 2)
  assert.equal(queue.waiting.length, 2)
  assert.deepEqual([...queue.waiting].sort((a, b) => Number(a.id) - Number(b.id)), [make(1), make(2)])
  assert.equal(queue.clear(), 2)
  assert.equal(queue.waiting.length, 0)
  assert.deepEqual(queue.current, make(0))
  assert.equal(queue.clear(), 0)
})

function opusHeader(channels = 2) {
  const buffer = Buffer.alloc(47)
  buffer.write('OggS')
  buffer[26] = 1
  buffer[27] = 19
  buffer.write('OpusHead', 28)
  buffer[36] = 1
  buffer[37] = channels
  buffer.writeUInt32LE(48_000, 40)
  return buffer
}

test('catalog validates headers and rejects traversal, duplicates, and symlinks', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'prism-media-'))
  try {
    const catalog = join(temporary, 'catalog.json')
    const track = { id: 'first', title: 'First', file: 'first.ogg' }
    await writeFile(join(temporary, 'first.ogg'), opusHeader())
    await writeFile(catalog, JSON.stringify([track]))
    const tracks = await readCatalog(catalog)
    assert.equal(tracks.get('first')?.title, 'First')
    assert.equal(dirname(tracks.get('first')!.path), temporary)
    for (const entries of [[track, track], [{ ...track, file: '../first.ogg' }]]) {
      await writeFile(catalog, JSON.stringify(entries))
      await assert.rejects(readCatalog(catalog))
    }
    await symlink(join(temporary, 'first.ogg'), join(temporary, 'alias.ogg'))
    await writeFile(catalog, JSON.stringify([{ ...track, file: 'alias.ogg' }]))
    await assert.rejects(readCatalog(catalog))
    await writeFile(catalog, JSON.stringify([track]))
    await writeFile(join(temporary, 'first.ogg'), opusHeader(1))
    await assert.rejects(readCatalog(catalog), /stereo Ogg Opus/)
  } finally {
    await rm(temporary, { recursive: true, force: true })
  }
})
