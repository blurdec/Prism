import assert from 'node:assert/strict'
import { test } from 'node:test'
import { provisionMusicRooms } from '../lib/discord/music-setup'
import type { Runtime, InteractionContext } from '../lib/community/runtime'
import type { SetupContext } from '../lib/server-setup/discord'

const origin = 'https://prism.example'
const guildId = '1000000000000000001'
const botId = '1000000000000000002'
const actor = '1000000000000000003'
const categoryId = '1000000000000000004'
const channelId = '1000000000000000005'
const voiceId = '1000000000000000006'
const messageId = '1000000000000000007'
const ctx: InteractionContext = { guildId, guildName: '', channelId, messageId: null, member: { userId: actor, name: 'Tester', roles: [], permissions: 16n, bot: false } }
const config = { clientId: botId, origin, clientSecret: 'test-fixture', redirectUri: origin + '/api/auth/callback', sessionSecret: '0'.repeat(64), secure: true, databaseUrl: 'postgres://test:test@localhost/db' }

test('setup creates the Discord rooms, publishes the actual panel, and reuses it on another run', async () => {
  const channels: SetupContext['snapshot']['channels'] = []
  const calls: string[] = []
  let topic = 'Existing room information'
  const rt: Runtime = { config, botId, origin, async discord(path, init) {
    calls.push(`${init?.method ?? 'GET'} ${path}`)
    const payload: unknown = typeof init?.body === 'string' ? JSON.parse(init.body) : null
    if (init?.method === 'POST' && path === `/guilds/${guildId}/channels`) {
      assert.ok(payload && typeof payload === 'object' && 'type' in payload && 'name' in payload)
      const id = payload.type === 4 ? categoryId : payload.type === 0 ? channelId : voiceId
      channels.push({ id, name: String(payload.name), type: Number(payload.type), parentId: 'parent_id' in payload ? String(payload.parent_id) : null })
      return Response.json({ id })
    }
    if (init?.method === 'POST' && path === `/channels/${channelId}/messages`) {
      assert.ok(payload && typeof payload === 'object' && 'enforce_nonce' in payload && payload.enforce_nonce)
      assert.match(JSON.stringify(payload), /Type a song name or paste a link in this channel to play/)
      assert.match(JSON.stringify(payload), /"custom_id":"prism:music:request"/)
      assert.match(JSON.stringify(payload), /prism-music-banner\.webp/)
      assert.match(JSON.stringify(payload), /"flags":32768,"components":\[\{"type":17/)
      assert.match(JSON.stringify(payload), /allowed_mentions/)
      assert.match(JSON.stringify(payload), new RegExp(`discord\\.com/channels/${guildId}/${voiceId}`))
      return Response.json({ id: messageId })
    }
    if (init?.method === 'PATCH' && path === `/channels/${channelId}`) {
      assert.ok(payload && typeof payload === 'object' && 'topic' in payload)
      topic = String(payload.topic)
      return Response.json({ id: channelId })
    }
    if (path.endsWith('?limit=25')) return Response.json([])
    if (path.endsWith(messageId)) return Response.json({ id: messageId })
    throw new Error('Unexpected request')
  } }
  const readSetup = async () => ({ botTopPosition: 1, viewerOwner: false, snapshot: { shared: '16', features: [], channels: [...channels], roles: [] } })
  const publishAccess = async () => ({ topic })
  const first = await provisionMusicRooms(rt, ctx, null, readSetup, publishAccess)
  assert.match(first.content, /ตั้งค่าห้องเพลงแล้ว/)
  assert.deepEqual(first.panel, { channelId, messageId })
  assert.deepEqual(channels.map(channel => ({ name: channel.name, parentId: channel.parentId })), [
    { name: 'Prism Music', parentId: null }, { name: 'prism-music', parentId: categoryId }, { name: 'Prism Music', parentId: categoryId },
  ])
  assert.equal(topic, `Existing room information\nPrism Music panel: ${messageId}`)
  calls.length = 0
  const repeated = await provisionMusicRooms(rt, ctx, first.panel, readSetup, publishAccess)
  assert.deepEqual(repeated.panel, first.panel)
  assert.deepEqual(calls, [`GET /channels/${channelId}/messages/${messageId}`])
})

test('setup checks shared Manage Channels before writing anything', async () => {
  const rt: Runtime = { config, botId, origin, discord: async () => { assert.fail('Discord write should be blocked') } }
  const result = await provisionMusicRooms(rt, ctx, null,
    async () => ({ botTopPosition: 1, viewerOwner: false, snapshot: { shared: '0', features: [], channels: [], roles: [] } }),
    async () => { assert.fail('Target permission check should not run') })
  assert.equal(result.panel, null)
  assert.match(result.content, /Manage Channels/)
  assert.match(result.content, /ทั้งคุณและ Prism/, 'replies in Thai by default')
  const english = await provisionMusicRooms(rt, { ...ctx, locale: 'en' }, null,
    async () => ({ botTopPosition: 1, viewerOwner: false, snapshot: { shared: '0', features: [], channels: [], roles: [] } }),
    async () => { assert.fail('Target permission check should not run') })
  assert.match(english.content, /^You and Prism both need Manage Channels/)
})
