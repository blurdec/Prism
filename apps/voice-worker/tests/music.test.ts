import assert from 'node:assert/strict'
import { mkdtemp, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { DAVE_PROTOCOL_VERSION } from '@snazzah/davey'
import { readCatalog } from '../src/catalog.js'
import { parseCommand, readWorkerConfig } from '../src/commands.js'
import { MusicQueue } from '../src/queue.js'

const guildId = '123456789012345678'

test('the DAVE library loads and exports a compatible protocol version', () => {
  assert.ok(Number.isInteger(DAVE_PROTOCOL_VERSION) && DAVE_PROTOCOL_VERSION >= 1)
})

test('only scoped commands and safe catalog IDs are accepted', () => {
  assert.deepEqual(parseCommand('  !prism   play  first-song ', '!prism'), { type: 'play', trackId: 'first-song' })
  assert.deepEqual(parseCommand('!prism queue', '!prism'), { type: 'queue' })
  assert.deepEqual(parseCommand('!prism', '!prism'), { type: 'help' })
  assert.deepEqual(parseCommand('!prism skip extra', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism play https://example.invalid/track.ogg', '!prism'), { type: 'invalid' })
  assert.deepEqual(parseCommand('!prism play ../../track', '!prism'), { type: 'invalid' })
  assert.equal(parseCommand('!prismatic play first-song', '!prism'), null)
  assert.equal(parseCommand('Hello', '!prism'), null)
})

test('worker requires a bounded guild allowlist and a local catalog', () => {
  const env = { DISCORD_BOT_TOKEN: 'fixture', PRISM_MUSIC_GUILD_IDS: guildId, PRISM_MUSIC_CATALOG: '/media/catalog.json' }
  assert.equal(readWorkerConfig(env).prefix, '!prism')
  assert.deepEqual([...readWorkerConfig(env).guildIds], [guildId])
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_GUILD_IDS: 'unknown-id' }))
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_CATALOG: '' }))
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_PREFIX: 'bad prefix' }))
})

test('queue remains FIFO and caps waiting tracks', () => {
  const queue = new MusicQueue()
  const make = (i: number) => ({ track: { id: String(i), title: 'Track', path: '/media/track.ogg' }, requestedBy: 'fixture' })
  for (let i = 0; i < 20; i++) assert.ok(queue.add(make(i)))
  assert.equal(queue.add(make(20)), false)
  assert.equal(queue.waiting.length, 20)
  for (let i = 0; i < 20; i++) assert.deepEqual(queue.next(), make(i))
  assert.equal(queue.next(), null)
  assert.equal(queue.current, null)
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
