import assert from 'node:assert/strict'
import { test } from 'node:test'
import postgres from 'postgres'
import { attachChamber, readChamber, reserveChamber, transferChamber } from '../lib/community/tools-db'
import { defaultCommunity } from '../lib/community/settings'
import { chamberPanelAction, handleToolCommand, handleVoiceEvent } from '../lib/community/tools-runtime'
import type { InteractionContext, Runtime } from '../lib/community/runtime'
import { permissionBits as p } from '../lib/discord/permissions'
import type { DashboardConfig } from '../lib/dashboard/config'

const testDatabase = process.env.PRISM_TEST_DATABASE_URL
const guildId = '1980000000000000001'
const [ari, mint, nok] = ['1980000000000000002', '1980000000000000003', '1980000000000000004']
const config = { databaseUrl: testDatabase } as unknown as DashboardConfig

test('a Chamber moves to a new owner only when they have no Chamber of their own', { skip: !testDatabase }, async () => {
  const sql = postgres(testDatabase!, { max: 1 })
  try {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    const first = await reserveChamber(config, guildId, 'Chamber test', ari)
    const second = await reserveChamber(config, guildId, 'Chamber test', nok)
    assert.ok(first?.created && second?.created)
    await attachChamber(config, first.chamber.id, '1980000000000000010')

    assert.equal(await transferChamber(config, guildId, first.chamber.id, nok, ari), false, 'nok already owns a Chamber')
    assert.equal(await transferChamber(config, guildId, first.chamber.id, mint, ari), true)
    const moved = await readChamber(config, guildId, { channelId: '1980000000000000010' })
    assert.equal(moved?.ownerId, mint)
    assert.equal(await readChamber(config, guildId, { ownerId: ari }), null)
    assert.equal(await transferChamber(config, guildId, first.chamber.id, '1980000000000000005', ari), false, 'stale owner cannot transfer')
    assert.equal(await transferChamber(config, '1980000000000000099', first.chamber.id, ari, mint), false, 'another server cannot move it')
  } finally {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    await sql.end()
  }
})

const channel = '1980000000000000010'
const botId = '1980000000000000011'
const textChannel = '1980000000000000012'
const memberContext = (userId: string, channelId = channel): InteractionContext => ({
  guildId, channelId, guildName: 'Chamber test', locale: 'en', messageId: null,
  member: { userId, name: 'Member', roles: [], permissions: 0n, bot: false },
})
const voice = (subcommand: string, member?: string) => ({
  id: '1980000000000000020',
  data: { options: [{ type: 1, name: subcommand, options: member ? [{ type: 6, name: 'member', value: member }] : [] }] },
})
const settings = defaultCommunity()
settings.chambers.enabled = true

async function withRoom(run: () => Promise<void>) {
  const sql = postgres(testDatabase!, { max: 1 })
  try {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    const reserved = await reserveChamber(config, guildId, 'Chamber test', ari)
    assert.ok(reserved?.created)
    await attachChamber(config, reserved.chamber.id, channel)
    await run()
  } finally {
    await sql`delete from prism_community.chambers where guild_id = ${guildId}`
    await sql.end()
  }
}

function fakeRoom() {
  const members = new Map([[ari, channel], [mint, channel], [nok, channel]])
  let ownerVoiceError = 0
  let rejectPatch = false
  let losePatchReply = false
  let overwrites: { id: string; type: number; allow: string; deny: string }[] = []
  let patches = 0
  let deletes = 0
  const rt: Runtime = {
    config, botId, origin: 'https://example.test',
    async discord(path, request) {
      if (path.includes('/voice-states/')) {
        const user = path.split('/').at(-1)!
        const voiceChannel = members.get(user)
        if (user === ari && ownerVoiceError) return Response.json({}, { status: ownerVoiceError })
        return voiceChannel ? Response.json({ channel_id: voiceChannel }) : Response.json({ code: 10065 }, { status: 404 })
      }
      if (path === '/guilds/' + guildId) return Response.json({ owner_id: botId })
      if (path === '/guilds/' + guildId + '/roles') return Response.json([])
      if (path === '/guilds/' + guildId + '/members/' + botId) return Response.json({ roles: [] })
      if (path === '/channels/' + channel && request?.method === 'GET') return Response.json({ id: channel, permission_overwrites: overwrites })
      if (path === '/channels/' + channel && request?.method === 'PATCH') {
        patches++
        if (rejectPatch) return Response.json({}, { status: 403 })
        overwrites = JSON.parse(String(request.body)).permission_overwrites
        if (losePatchReply) throw new Error('Lost Discord response')
        return Response.json({ id: channel, permission_overwrites: overwrites })
      }
      if (path === '/channels/' + channel && request?.method === 'DELETE') {
        deletes++
        return new Response(null, { status: 204 })
      }
      throw new Error('Unexpected Discord request ' + path)
    },
  }
  return { rt, members, overs: () => overwrites, patches: () => patches, deletes: () => deletes, failOwnerVoice: (status: number) => { ownerVoiceError = status }, failPatch: () => { rejectPatch = true }, losePatchReply: () => { losePatchReply = true } }
}

test('slash and panel actions keep lock and visibility independent', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  await chamberPanelAction(room.rt, memberContext(ari), 'lock', {}, settings)
  await handleToolCommand(room.rt, memberContext(ari, textChannel), 'chamber', voice('hide'), settings)
  assert.equal(BigInt(room.overs().find(item => item.id === guildId)?.deny ?? 0), p.CONNECT | p.VIEW_CHANNEL)
  await handleToolCommand(room.rt, memberContext(ari, textChannel), 'chamber', voice('show'), settings)
  assert.equal(BigInt(room.overs().find(item => item.id === guildId)?.deny ?? 0), p.CONNECT)
}))

test('claim rejects failed owner voice checks and accepts Discord’s unknown voice state', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.members.delete(ari)
  for (const status of [403, 404, 429, 503]) {
    room.failOwnerVoice(status)
    await chamberPanelAction(room.rt, memberContext(mint), 'claim', {}, settings)
    assert.equal((await readChamber(config, guildId, { channelId: channel }))?.ownerId, ari)
  }
  room.failOwnerVoice(0)
  await handleToolCommand(room.rt, memberContext(mint, textChannel), 'chamber', voice('claim'), settings)
  assert.equal((await readChamber(config, guildId, { channelId: channel }))?.ownerId, mint)
  assert.equal(room.patches(), 1)
}))

test('failed Discord transfer leaves the previous owner in place', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.failPatch()
  await handleToolCommand(room.rt, memberContext(ari, textChannel), 'chamber', voice('transfer', mint), settings)
  assert.equal(room.patches(), 1)
  assert.equal((await readChamber(config, guildId, { channelId: channel }))?.ownerId, ari)
}))

test('simultaneous slash and panel claims update ownership and permissions once', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.members.delete(ari)
  await Promise.all([
    handleToolCommand(room.rt, memberContext(mint, textChannel), 'chamber', voice('claim'), settings),
    chamberPanelAction(room.rt, memberContext(nok), 'claim', {}, settings),
  ])
  const owner = (await readChamber(config, guildId, { channelId: channel }))?.ownerId
  assert.ok(owner === mint || owner === nok)
  assert.equal(room.patches(), 1)
  assert.equal(room.overs().find(item => item.id === owner)?.allow, String(p.CONNECT | p.VIEW_CHANNEL))
}))

test('an empty-room event does not delete a Chamber reoccupied by its owner', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.members.delete(mint)
  await handleVoiceEvent(room.rt, guildId, 'Chamber test', {
    kind: 'voice', id: 'empty', userId: mint, name: 'Member', joinedId: null, leftId: channel, leftEmpty: true,
  }, settings)
  assert.equal(room.deletes(), 0)
  assert.equal((await readChamber(config, guildId, { channelId: channel }))?.ownerId, ari)
}))

test('an empty-room event deletes the Discord channel and stored room', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.members.clear()
  const result = await handleVoiceEvent(room.rt, guildId, 'Chamber test', {
    kind: 'voice', id: 'empty', userId: ari, name: 'Member', joinedId: null, leftId: channel, leftEmpty: true,
  }, settings)
  assert.equal(room.deletes(), 1)
  assert.equal(result.removed, channel)
  assert.equal(await readChamber(config, guildId, { channelId: channel }), null)
}))

test('a transfer whose Discord response is lost checks whether the permissions changed', { skip: !testDatabase }, async () => withRoom(async () => {
  const room = fakeRoom()
  room.losePatchReply()
  await handleToolCommand(room.rt, memberContext(ari, textChannel), 'chamber', voice('transfer', mint), settings)
  assert.equal((await readChamber(config, guildId, { channelId: channel }))?.ownerId, mint)
  assert.equal(room.overs().find(item => item.id === mint)?.allow, String(p.CONNECT | p.VIEW_CHANNEL))
}))
