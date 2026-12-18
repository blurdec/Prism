import assert from 'node:assert/strict'
import { mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import test from 'node:test'
import { Moodenglink, type Node } from 'moodenglink'
import { readCatalog } from '../src/catalog.js'
import { readWorkerConfig } from '../src/commands.js'
import { MusicQueue } from '../src/queue.js'
import { pageSearchText, playerTrack, musicLink, resolveTrack, shortMusicLink, soundcloudAlternative, searchIdentifiers, supportsDAVE, trackHasRequest } from '../src/lavalink.js'

const guildId = '123456789012345678'

test('only stable Lavalink v4 releases with supported DAVE behavior pass version validation', () => {
  for (const compatible of ['4.2.2', '4.2.10', '4.3.0']) assert.equal(supportsDAVE(compatible), true)
  for (const incompatible of ['4.2.1', '4.1.2', '4.2.2-SNAPSHOT', '3.7.12', '5.0.0']) assert.equal(supportsDAVE(incompatible), false)
})

// A manager whose only node is marked connected and whose REST calls are recorded instead of sent.
function fixtureManager(rest: Partial<Node['rest']>) {
  const sent: unknown[] = []
  const manager = new Moodenglink({ nodes: [{ identifier: 'prism', host: 'lavalink.invalid', password: 'fixture' }], clientId: '123456789012345670',
    send: (_guild, payload) => { sent.push(payload) }, autoPlay: false, autoMove: false, voiceReconnectTries: 0,
    playerBehavior: { autoSkipOnError: false, destroyOnVoiceDisconnect: false, destroyOnQueueEnd: false } })
  const node = manager.nodes.get('prism')!
  node.connected = true
  Object.assign(node.rest, rest)
  return { manager, node, sent }
}

test('Moodenglink forwards the Discord voice channel ID and session for Lavalink DAVE', async () => {
  const updates: unknown[] = []
  const { manager, sent } = fixtureManager({ async updatePlayer(guild: string, body: unknown) { updates.push({ guild, body }); return {} as never } })
  const player = manager.create({ guild: guildId, voiceChannel: '123456789012345679', selfDeafen: true })
  player.connect()
  assert.deepEqual(sent, [{ op: 4, d: { guild_id: guildId, channel_id: '123456789012345679', self_mute: false, self_deaf: true } }])
  manager.updateVoiceState({ t: 'VOICE_SERVER_UPDATE', d: { guild_id: guildId, token: 'fixture-token', endpoint: 'fixture.discord.media' } } as never)
  assert.equal(updates.length, 0, 'nothing is sent to Lavalink until both voice packets arrive')
  manager.updateVoiceState({ t: 'VOICE_STATE_UPDATE', d: { guild_id: guildId, user_id: '123456789012345670', channel_id: '123456789012345679', session_id: 'fixture-session' } } as never)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(updates, [{ guild: guildId, body: { voice: {
    token: 'fixture-token', endpoint: 'fixture.discord.media', sessionId: 'fixture-session', channelId: '123456789012345679',
  } } }])
})

test('playback sends only the encoded track and Prism request ID, and a finished track does not start anything by itself', async () => {
  const updates: { body: Record<string, unknown> }[] = []
  const { manager, node } = fixtureManager({ async updatePlayer(_guild: string, body: unknown) { updates.push({ body: body as Record<string, unknown> }); return {} as never } })
  const player = manager.create({ guild: guildId, voiceChannel: '123456789012345679' })
  player.connected = true
  await player.play({ track: playerTrack({ title: 'Song', encoded: 'QAAA', artist: 'Artist', durationMs: 1000 }, 'request-1') })
  assert.deepEqual(updates[0]!.body.track, { encoded: 'QAAA', userData: { prismRequestId: 'request-1' } })
  const ended: unknown[] = []
  manager.on('trackEnd', (_player, _track, payload) => ended.push(payload.track.userData))
  const raw = { op: 'event', type: 'TrackEndEvent', guildId, reason: 'finished',
    track: { encoded: 'QAAA', info: { identifier: '', title: 'Song', author: 'Artist', length: 1000, sourceName: 'soundcloud', isSeekable: true, isStream: false, position: 0, uri: null, artworkUrl: null, isrc: null }, pluginInfo: {}, userData: { prismRequestId: 'request-1' } } }
  ;(node as unknown as { handleEvent(payload: unknown): void }).handleEvent(raw)
  await new Promise(resolve => setImmediate(resolve))
  assert.deepEqual(ended, [{ prismRequestId: 'request-1' }])
  assert.equal(updates.length, 1, 'with its own queue empty and autoplay off, the client sends nothing after a finished track')
})

test('track lookups search YouTube, then SoundCloud, and skip live streams', async () => {
  const asked: string[] = []
  const results: Record<string, unknown> = {
    'ytsearch:good song': { loadType: 'error', data: { message: 'no youtube plugin' } },
    'scsearch:good song': { loadType: 'search', data: [
      { encoded: 'stream', info: { title: 'Live', sourceName: 'soundcloud', isStream: true } },
      { encoded: 'good', info: { title: 'Good\u0007 song', author: 'Band', length: 2000, sourceName: 'soundcloud', isStream: false, artworkUrl: 'https://i1.sndcdn.com/a.jpg' } },
    ] },
  }
  const node = { rest: { async loadTracks(identifier: string) { asked.push(identifier); return results[identifier] ?? { loadType: 'empty', data: {} } } } } as unknown as Node
  assert.deepEqual(await resolveTrack(node, 'good song', undefined), { title: 'Good song', encoded: 'good', artist: 'Band', durationMs: 2000, artworkUrl: 'https://i1.sndcdn.com/a.jpg' })
  assert.equal(await resolveTrack(node, 'https://example.com/x.mp3', undefined), null, 'links to other sites are never sent to Lavalink')
  assert.deepEqual(asked, ['ytsearch:good song', 'scsearch:good song'])
  const local = { rest: { async loadTracks() { return { loadType: 'track', data: { encoded: 'local', info: { sourceName: 'local', length: 5 } } } } } } as unknown as Node
  assert.deepEqual(await resolveTrack(local, 'first-song', { title: 'First', path: '/music/first.mp3' } as never), { title: 'First', encoded: 'local', durationMs: 5 })
  const wrong = { rest: { async loadTracks() { return { loadType: 'track', data: { encoded: 'x', info: { sourceName: 'http' } } } } } } as unknown as Node
  assert.equal(await resolveTrack(wrong, 'first-song', { title: 'First', path: '/music/first.mp3' } as never), null, 'a catalog entry must load from local files')
})

test('a supported link loads as is, and a playlist link plays its chosen song', async () => {
  const asked: string[] = []
  const node = { rest: { async loadTracks(identifier: string) {
    asked.push(identifier)
    return { loadType: 'playlist', data: { info: { name: 'Mix', selectedTrack: 1 }, tracks: [
      { encoded: 'first', info: { title: 'First', sourceName: 'youtube' } },
      { encoded: 'chosen', info: { title: 'Chosen', author: 'Artist', sourceName: 'youtube', artworkUrl: 'https://i.ytimg.com/vi/x/hq.jpg' } },
    ] } }
  } } } as unknown as Node
  assert.deepEqual(await resolveTrack(node, 'https://www.youtube.com/watch?v=abc&list=xyz', undefined),
    { title: 'Chosen', encoded: 'chosen', artist: 'Artist', artworkUrl: 'https://i.ytimg.com/vi/x/hq.jpg' })
  assert.deepEqual(asked, ['https://www.youtube.com/watch?v=abc&list=xyz'])
})

test('terminal events only advance their exact queued request', () => {
  assert.equal(trackHasRequest({ userData: { prismRequestId: 'first' } }, 'first'), true)
  assert.equal(trackHasRequest({ userData: { prismRequestId: 'previous' } }, 'first'), false)
  assert.equal(trackHasRequest({ userData: null }, 'first'), false)
  assert.equal(trackHasRequest({}, 'first'), false)
})

test('titles become YouTube then SoundCloud searches; only music-site links pass through', () => {
  assert.deepEqual(searchIdentifiers('  first-song '), ['ytsearch:first-song', 'scsearch:first-song'])
  assert.deepEqual(searchIdentifiers('เพลง ทดสอบ - Artist'), ['ytsearch:เพลง ทดสอบ - Artist', 'scsearch:เพลง ทดสอบ - Artist'])
  assert.deepEqual(searchIdentifiers('ytsearch:x'), ['ytsearch:ytsearch:x', 'scsearch:ytsearch:x'], 'our prefix always comes first')
  for (const link of ['https://youtu.be/abc', 'https://open.spotify.com/track/abc', 'https://music.apple.com/th/album/x/1?i=2', 'http://soundcloud.com/a/b'])
    assert.equal(searchIdentifiers(link).length, 1, link)
  assert.equal(musicLink('http://soundcloud.com/a/b'), 'https://soundcloud.com/a/b')
  for (const query of ['https://example.invalid/track.ogg', 'http://100.64.0.1:2333/v4/info', 'https://user:pw@youtube.com/x', 'file:///etc/passwd', '', '!!!'])
    assert.deepEqual(searchIdentifiers(query), [], query)
})

test('worker takes an optional guild allowlist and a private Lavalink origin', () => {
  const env = { DISCORD_BOT_TOKEN: 'fixture', PRISM_MUSIC_GUILD_IDS: guildId, LAVALINK_URL: 'http://lavalink:2333', LAVALINK_PASSWORD: 'fixture-long-password' }
  assert.deepEqual([...readWorkerConfig(env).guildIds!], [guildId])
  assert.equal(readWorkerConfig({ ...env, PRISM_MUSIC_GUILD_IDS: '' }).guildIds, null)
  assert.equal(readWorkerConfig({ ...env, PRISM_MUSIC_GUILD_IDS: undefined }).guildIds, null)
  assert.throws(() => readWorkerConfig({ ...env, PRISM_MUSIC_GUILD_IDS: 'unknown-id' }))
  assert.equal(readWorkerConfig(env).catalogPath, undefined)
  assert.throws(() => readWorkerConfig({ ...env, LAVALINK_URL: 'http://lavalink:2333/v4' }))
  assert.throws(() => readWorkerConfig({ ...env, LAVALINK_PASSWORD: 'short' }))
  assert.doesNotThrow(() => readWorkerConfig({ ...env, LAVALINK_URL: 'http://100.87.0.1:2333', LAVALINK_PASSWORD: 'eightchr' }))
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
    assert.equal(dirname(tracks.get('first')!.path), await realpath(temporary)) // the catalog resolves links: macOS /var is /private/var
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

test('long share links are shortened to the ids the player needs', () => {
  const thai = encodeURIComponent('ปลายความฝัน-ซิงเกิล').repeat(4)
  const apple = `https://music.apple.com/th/album/${thai}/1712345678?i=1712345679&l=en-GB&ls=1`
  assert.ok(apple.length > 200)
  assert.equal(shortMusicLink(apple), 'https://music.apple.com/th/album/1712345678?i=1712345679')
  assert.equal(musicLink(apple), 'https://music.apple.com/th/album/1712345678?i=1712345679')
  assert.equal(shortMusicLink('https://open.spotify.com/intl-th/track/4uLU6hMCjMI75M1A2tKUQC?si=abc123&context=x'), 'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')
  assert.equal(shortMusicLink('https://www.youtube.com/watch?v=dQw4w9WgXcQ&pp=ygUFaGVsbG8%3D&feature=share'), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ')
  assert.equal(shortMusicLink('https://youtu.be/dQw4w9WgXcQ?si=abc'), 'https://youtu.be/dQw4w9WgXcQ')
  assert.equal(shortMusicLink('Slapkiss ปลายความฝัน'), 'Slapkiss ปลายความฝัน')
  assert.equal(shortMusicLink('https://example.com/a?b=c'), 'https://example.com/a?b=c')
})

test('a Spotify or Apple Music page gives search words when the node cannot open the link', async () => {
  assert.equal(pageSearchText('<head><title>Blinding Lights - song and lyrics by The Weeknd | Spotify</title><meta property="og:title" content="Blinding Lights"/></head>', 'open.spotify.com'), 'Blinding Lights The Weeknd')
  assert.equal(pageSearchText('<meta property="og:title" content="Blinding Lights"><meta property="og:description" content="Listen to Blinding Lights on Spotify. Song · The Weeknd · 2019.">', 'open.spotify.com'), 'Blinding Lights The Weeknd')
  assert.equal(pageSearchText('<meta property="og:title" content="ทางของฝุ่น by Atom Chanakan on Apple Music">', 'music.apple.com'), 'ทางของฝุ่น Atom Chanakan')
  assert.equal(pageSearchText('<html></html>', 'open.spotify.com'), null)
})

test('a song that will not stream is looked up again on SoundCloud by title and artist', async () => {
  const asked: string[] = []
  const node = { rest: { loadTracks: async (identifier: string) => {
    asked.push(identifier)
    return { loadType: 'search', data: [{ encoded: 'sc-track', info: { title: 'Song', author: 'Artist', length: 120_000, isStream: false, artworkUrl: 'https://i1.sndcdn.com/a.jpg' } }] }
  } } } as unknown as Node
  const alternative = await soundcloudAlternative(node, { title: 'Song', artist: 'Artist', encoded: 'yt-track' })
  assert.deepEqual(asked, ['scsearch:Song Artist'])
  assert.equal(alternative?.encoded, 'sc-track')
  assert.equal(alternative?.artworkUrl, 'https://i1.sndcdn.com/a.jpg')
  // The same encoded track again, or nothing found, means there is no second chance.
  assert.equal(await soundcloudAlternative(node, { title: 'Song', artist: 'Artist', encoded: 'sc-track' }), null)
  const empty = { rest: { loadTracks: async () => ({ loadType: 'empty', data: {} }) } } as unknown as Node
  assert.equal(await soundcloudAlternative(empty, { title: 'Song', encoded: 'yt-track' }), null)
})
