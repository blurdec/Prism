import assert from 'node:assert/strict'
import { test } from 'node:test'
import { desiredGuildCommands } from '../lib/community/commands'
import { defaultCommunity, readCommunity } from '../lib/community/settings'
import type { MusicRow } from '../lib/music/commands'
import { handleMusic, runMusicRequest, type MusicStore } from '../lib/music/queue-server'
import type { DashboardConfig } from '../lib/dashboard/config'

const row: MusicRow = { id: '223456789012345678', guildId: '123456789012345678', userId: '323456789012345678', locale: 'th', action: 'skip', query: null, position: null }
const fast = { timeoutMs: 50, stepMs: 5, sleep: (ms: number) => new Promise(resolve => setTimeout(resolve, ms)) }

function store(outcomes: ({ state: string; result: string | null; playing: boolean } | null)[], options: { insert?: () => Promise<boolean>; expire?: boolean } = {}) {
  const calls: string[] = []
  const value: MusicStore = {
    insert: async () => { calls.push('insert'); return options.insert ? options.insert() : true },
    read: async () => outcomes.length > 1 ? outcomes.shift()! : outcomes[0] ?? null,
    expire: async () => { calls.push('expire'); return options.expire ?? true },
  }
  return { value, calls }
}

test('music commands are registered only while Settings → Music is on, and other saves keep them', () => {
  const names = (settings: ReturnType<typeof defaultCommunity>) => desiredGuildCommands(settings).map(command => command.name)
  // /setup posts the music panel; it is registered with the music commands (see desiredGuildCommands).
  const music = ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'volume', 'join', 'leave', 'setup', 'tts']
  assert.deepEqual(names(defaultCommunity()), [])
  const stored = readCommunity({ musicEnabled: true })
  // /spectrum and /goal come with any activity module; /focus speaks through the music worker.
  const activity = ['spectrum', 'stats', 'goal', 'focus']
  assert.deepEqual(names(stored), [...music, ...activity])
  assert.deepEqual(names({ ...stored, modCommands: { enabled: true } }), ['timeout', 'kick', 'ban', 'warn', 'warns', 'purge', 'untimeout', 'unban', 'case', ...music, ...activity])
})

test('the worker reply is returned with queue buttons while a song is playing', async () => {
  const fake = store([{ state: 'pending', result: null, playing: false }, { state: 'done', result: 'ข้ามแล้ว คิวว่าง', playing: false }])
  assert.deepEqual(await runMusicRequest(fake.value, row, fast), { content: 'ข้ามแล้ว คิวว่าง', components: undefined })
  const playing = store([{ state: 'done', result: 'กำลังเล่น: Song', playing: true }])
  const reply = await runMusicRequest(playing.value, row, fast)
  assert.equal(reply.content, 'กำลังเล่น: Song')
  assert.equal(reply.components?.[0].components.length, 5)
})

test('a /play that queued a track is drawn as a card; foreign artwork hosts are dropped', async () => {
  const result = JSON.stringify({ card: { title: 'Song *one*', artist: 'Band', durationMs: 285_000, artworkUrl: 'https://i.ytimg.com/vi/x/hq.jpg', position: 2 }, message: 'เพิ่มเข้าคิวแล้ว: Song' })
  const reply = await runMusicRequest(store([{ state: 'done', result, playing: true }]).value, { ...row, action: 'play', query: 'song' }, fast)
  const embed = (reply as { embeds?: { author?: { name: string }; title?: string; description?: string; image?: { url: string } }[] }).embeds![0]!
  assert.equal(reply.content, '')
  assert.equal(embed.author?.name, 'เพิ่มเข้าคิวแล้ว · ลำดับที่ 2')
  assert.equal(embed.title, 'Song \\*one\\*')
  assert.match(embed.description!, /\*\*Band\*\*  ·  `4:45`\nขอโดย <@323456789012345678>/)
  assert.equal(embed.image?.url, 'https://i.ytimg.com/vi/x/hq.jpg')
  assert.equal(reply.components?.[0].components.length, 5)
  const foreign = JSON.stringify({ card: { title: 'S', artist: null, durationMs: null, artworkUrl: 'https://evil.test/a.png', position: 0 }, message: 'x' })
  const now = await runMusicRequest(store([{ state: 'done', result: foreign, playing: true }]).value, { ...row, action: 'play', query: 'song' }, fast)
  const first = (now as { embeds?: { author?: { name: string }; image?: { url: string } }[] }).embeds![0]!
  assert.equal(first.author?.name, 'กำลังเล่น · Now playing')
  assert.match(first.image?.url ?? '', /prism-music-banner/)
})

test('an unclaimed request expires and reports the worker offline; a claimed one says it is still working', async () => {
  const idle = store([{ state: 'pending', result: null, playing: false }])
  assert.match((await runMusicRequest(idle.value, row, fast)).content, /Music Worker ไม่ตอบกลับ/)
  assert.deepEqual(idle.calls, ['insert', 'expire'])
  const busy = store([{ state: 'running', result: null, playing: false }])
  assert.match((await runMusicRequest(busy.value, { ...row, locale: 'en' }, fast)).content, /took the command/)
  assert.deepEqual(busy.calls, ['insert'])
  const broken = store([], { insert: async () => { throw new Error('db down') } })
  assert.match((await runMusicRequest(broken.value, row, fast)).content, /ส่งคำสั่งเพลงไม่สำเร็จ/)
})

test('a cold database connection that fails once is retried, so the request still reaches the worker', async () => {
  let tries = 0
  const flaky = store([{ state: 'done', result: 'ข้ามแล้ว', playing: false }], { insert: async () => { if (++tries === 1) throw new Error('connect'); return true } })
  assert.equal((await runMusicRequest(flaky.value, row, fast)).content, 'ข้ามแล้ว')
  assert.deepEqual(flaky.calls, ['insert', 'insert'])
  let reads = 0
  const enabledOnce = async () => { if (++reads === 1) throw new Error('connect'); return false }
  const fake = store([])
  assert.match((await handleMusic({} as DashboardConfig, { id: row.id, locale: 'en-US' }, row.guildId, row.userId, { action: 'skip', query: null, position: null }, fake.value, enabledOnce)).content, /Music is off/)
})

test('handleMusic refuses when Music is off or the settings cannot be read, before queueing anything', async () => {
  const config = {} as DashboardConfig
  const fake = store([])
  const payload = { id: '223456789012345678', locale: 'en-US' }
  const request = { action: 'skip' as const, query: null, position: null }
  assert.match((await handleMusic(config, payload, row.guildId, row.userId, request, fake.value, async () => false)).content, /Music is off/)
  assert.match((await handleMusic(config, payload, row.guildId, row.userId, request, fake.value, async () => { throw new Error('db') })).content, /could not send/)
  assert.match((await handleMusic(config, payload, row.guildId, row.userId, null, fake.value, async () => true)).content, /not valid/)
  assert.deepEqual(fake.calls, [])
})
