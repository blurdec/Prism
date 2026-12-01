import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { commands } from '../src/commands.mjs'
import { openVoiceStore, serializeByGuild } from '../src/state.mjs'
import { applyRoomPlan, getTheme, planRooms, themes } from '../src/themes.mjs'
import { createVoiceRooms } from '../src/voice.mjs'

const access = { guildId: '1', botId: '2' }
const lobby = '20'
const room = '30'
const owner = '40'
const guest = '50'

test('registered theme choices have usable Thai and English room trees', () => {
  const decorator = commands.find(command => command.name === 'decorator')
  const choices = decorator.options[0].options[0].choices
  assert.deepEqual(choices.map(choice => choice.value), themes.map(theme => theme.id))
  assert.equal(choices.length, 4)
  for (const { value } of choices) {
    for (const language of ['th', 'en']) {
      const theme = getTheme(value, language)
      const seen = new Set()
      for (const item of theme.rooms) {
        assert.ok(item.name && item.name.length <= 100)
        assert.ok(!seen.has(item.key))
        if (item.parent) assert.ok(seen.has(item.parent))
        seen.add(item.key)
      }
    }
  }
})

test('theme plans reuse rooms only by exact category, name, and type', () => {
  const theme = getTheme('gaming-community', 'en')
  const channels = [
    { id: '10', type: 4, name: 'community', parentId: null },
    { id: '11', type: 0, name: 'general', parentId: '10' },
    { id: '12', type: 2, name: 'announcements', parentId: '10' },
    { id: '13', type: 0, name: 'staff', parentId: '10' },
  ]
  const plan = planRooms(theme, channels, { ...access, roleId: '21' })
  const byKey = Object.fromEntries(plan.map(item => [item.key, item]))
  assert.equal(byKey.lobby.existingId, '10')
  assert.equal(byKey.general.existingId, '11')
  assert.equal(byKey.announcements.status, 'create')
  assert.equal(byKey.staff.status, 'blocked')
  const ambiguous = planRooms(theme, [...channels, { ...channels[0], id: '14' }], access)
  assert.equal(ambiguous.find(item => item.key === 'general').status, 'blocked')
})

test('after a failed creation a new preview resumes without recreating completed rooms', async () => {
  const theme = getTheme('cozy-cafe', 'th')
  const channels = []
  const create = async (item, parentId) => {
    const id = String(channels.length + 10)
    channels.push({ id, type: item.type, name: item.name, parentId })
    return id
  }
  const first = await applyRoomPlan(planRooms(theme, channels, access), async (item, parentId) => {
    if (item.key === 'menu') throw new Error('simulated rate limit')
    return create(item, parentId)
  })
  assert.deepEqual({ created: first.created, failed: first.failed }, { created: 2, failed: 'เมนูแนะนำ' })
  assert.equal(channels[1].parentId, channels[0].id)
  assert.equal((await applyRoomPlan(planRooms(theme, channels, access), create)).created, theme.rooms.length - 2)
  assert.equal((await applyRoomPlan(planRooms(theme, channels, access), create)).created, 0)
})

function testVoice(t) {
  const dir = mkdtempSync(join(tmpdir(), 'prism-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const path = join(dir, 'voice.json')
  const store = openVoiceStore(path)
  store.update(access.guildId, settings => { settings.lobbyId = lobby; settings.categoryId = '21' })
  const locations = new Map([[owner, lobby], [guest, '22']])
  const log = []
  let present = false
  let time = 0
  const adapter = {
    ready: () => true,
    channelOf: (_guild, member) => locations.get(member),
    occupied: (_guild, channel) => [...locations.values()].includes(channel),
    voiceExists: async () => present,
    create: async (_guild, member, name, category) => {
      log.push(['create', member, name, category])
      present = true
      return room
    },
    move: async (_guild, member, channel) => {
      locations.set(member, channel)
      log.push(['move', member, channel])
    },
    remove: async (_guild, channel) => {
      present = false
      log.push(['remove', channel])
    },
  }
  return { store, path, locations, log, adapter, tick: ms => { time += ms }, now: () => time }
}

test('join-to-create moves the owner, reuses a live room, and retains state across a restart', async t => {
  const { store, path, log, locations, adapter } = testVoice(t)
  const voice = createVoiceRooms(store, adapter)
  const serialize = serializeByGuild()
  const join = () => serialize(access.guildId, () => voice.join(access.guildId, owner, lobby, 'Ari'))
  await Promise.all([join(), join()])
  assert.deepEqual(log, [['create', owner, '🔒・Ari', '21'], ['move', owner, room]])
  const next = createVoiceRooms(openVoiceStore(path), adapter)
  locations.set(owner, lobby)
  await next.join(access.guildId, owner, lobby, 'Ari')
  assert.deepEqual(log.at(-1), ['move', owner, room])
  assert.equal(log.filter(([action]) => action === 'create').length, 1)
})

test('cleanup only removes tracked empty rooms after grace and resets when someone joins', async t => {
  const { store, locations, log, adapter, tick, now } = testVoice(t)
  const voice = createVoiceRooms(store, adapter, now)
  await voice.join(access.guildId, guest, lobby, 'Guest')
  assert.deepEqual(log, [])
  await voice.join(access.guildId, owner, lobby, 'Ari')
  locations.delete(owner)
  await voice.sweep(access.guildId)
  tick(19_000)
  await voice.sweep(access.guildId)
  locations.set(guest, room)
  voice.markOccupied(room)
  locations.delete(guest)
  tick(1000)
  await voice.sweep(access.guildId)
  assert.equal(store.get(access.guildId).rooms[room], owner)
  tick(20_000)
  adapter.ready = () => false
  await voice.sweep(access.guildId)
  assert.equal(log.length, 2)
  adapter.ready = () => true
  await voice.sweep(access.guildId)
  assert.deepEqual(log.at(-1), ['remove', room])
  assert.deepEqual(store.get(access.guildId).rooms, {})
})

test('a member that leaves the lobby while creation is in flight is not moved', async t => {
  const { store, locations, log, adapter } = testVoice(t)
  const create = adapter.create
  adapter.create = async (...args) => {
    locations.delete(owner)
    return create(...args)
  }
  await createVoiceRooms(store, adapter).join(access.guildId, owner, lobby, 'Ari')
  assert.equal(log.length, 1)
  assert.equal(store.get(access.guildId).rooms[room], owner)
})
