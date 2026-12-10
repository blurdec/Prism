import assert from 'node:assert/strict'
import { generateKeyPairSync, sign } from 'node:crypto'
import { test } from 'node:test'
import { handleInteraction } from '../lib/discord/handler'
import { earnsXp, levelFromXp, progress, rewardChanges, rollXp, xpForLevel } from '../lib/community/levels'
import { eventPayload, giveawayPayload, parseCommunityPost, pollPayload, postNonce, winnerAnnouncement } from '../lib/community/posts'
import { canRunCustomCommand, defaultCommunity, mirroredKeys, parseCommunityChange, readCommunity } from '../lib/community/settings'
import {
  buildTranscript, componentText, panelPayload, parseTicketCustomId, signTranscriptLink, ticketChannelName, ticketOverwrites,
  ticketWelcomePayload, transcriptMessage, verifyTranscriptLink,
} from '../lib/community/tickets'

const guildId = '1300000000000000001'
const role = '1300000000000000002'
const channel = '1300000000000000003'
const secret = 'b2'.repeat(32)

test('ticket settings require a category and staff role when enabled, and keep transcripts when deleting channels', () => {
  const base = defaultCommunity().tickets
  assert.ok(parseCommunityChange({ module: 'tickets', settings: base }))
  assert.equal(parseCommunityChange({ module: 'tickets', settings: { ...base, enabled: true } }), null)
  assert.ok(parseCommunityChange({ module: 'tickets', settings: { ...base, enabled: true, categoryId: channel, staffRoleId: role } }))
  assert.equal(parseCommunityChange({ module: 'tickets', settings: { ...base, deleteOnClose: true, transcripts: false } }), null)
  assert.equal(parseCommunityChange({ module: 'tickets', settings: { ...base, title: 'x'.repeat(101) } }), null)
  assert.equal(parseCommunityChange({ module: 'tickets', settings: { ...base, extra: true } }), null, 'exact keys only')
  assert.equal(parseCommunityChange({ module: 'tickets', settings: base }, 'levels'), null, 'module must match the route')
})

test('level, command and autoresponder settings enforce limits and uniqueness', () => {
  const levels = defaultCommunity().levels
  assert.ok(parseCommunityChange({ module: 'levels', settings: { ...levels, rewards: [{ level: 10, roleId: role }, { level: 5, roleId: channel }] } }))
  assert.deepEqual((parseCommunityChange({ module: 'levels', settings: { ...levels, rewards: [{ level: 10, roleId: role }, { level: 5, roleId: channel }] } })!.settings as typeof levels).rewards.map(r => r.level), [5, 10], 'rewards sorted')
  assert.equal(parseCommunityChange({ module: 'levels', settings: { ...levels, rewards: [{ level: 5, roleId: role }, { level: 5, roleId: channel }] } }), null)
  assert.equal(parseCommunityChange({ module: 'levels', settings: { ...levels, minXp: 30, maxXp: 10 } }), null)
  assert.equal(parseCommunityChange({ module: 'levels', settings: { ...levels, cooldownSeconds: 5 } }), null)
  const command = { name: 'rules', description: 'Show the rules', response: 'Be kind.', private: false, roleId: null }
  assert.ok(parseCommunityChange({ module: 'customCommands', settings: [command] }))
  assert.equal(parseCommunityChange({ module: 'customCommands', settings: [{ ...command, name: 'Rules' }] }), null, 'lowercase names')
  assert.equal(parseCommunityChange({ module: 'customCommands', settings: [{ ...command, name: 'rank' }] }), null, 'reserved names')
  assert.equal(parseCommunityChange({ module: 'customCommands', settings: [command, command] }), null, 'duplicate names')
  assert.equal(parseCommunityChange({ module: 'customCommands', settings: Array.from({ length: 11 }, (_, i) => ({ ...command, name: 'c' + i })) }), null)
  assert.equal(parseCommunityChange({ module: 'customCommands', settings: [{ ...command, response: 'x'.repeat(1001) }] }), null)
  const rule = { id: 'abcd1234', trigger: 'hello', match: 'contains', response: 'Hi!', roleId: null, cooldownSeconds: 30, channelIds: [] }
  assert.ok(parseCommunityChange({ module: 'autoresponders', settings: [rule] }))
  assert.ok(parseCommunityChange({ module: 'autoresponders', settings: [{ ...rule, response: '', roleId: role }] }), 'role-only rule')
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [{ ...rule, response: '' }] }), null, 'must do something')
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [rule, { ...rule, id: 'abcd1235', trigger: 'HELLO' }] }), null, 'duplicate trigger')
  assert.equal(parseCommunityChange({ module: 'autoresponders', settings: [{ ...rule, match: 'regex' }] }), null)
  assert.deepEqual(parseCommunityChange({ module: 'customCommands', settings: [] })?.settings, [], 'empty list is valid')
})

test('reading stored settings is lenient and honours the existing XP switches', () => {
  assert.deepEqual(readCommunity(null), defaultCommunity())
  assert.deepEqual(readCommunity({ tickets: { broken: true } }).tickets, defaultCommunity().tickets)
  const legacy = readCommunity({ xpEnabled: true, levelNotifications: true })
  assert.equal(legacy.levels.enabled, true)
  assert.equal(legacy.levels.announce, true)
  assert.deepEqual(mirroredKeys({ module: 'levels', settings: { ...defaultCommunity().levels, enabled: true } }), { xpEnabled: true, levelNotifications: false })
  assert.deepEqual(mirroredKeys({ module: 'customCommands', settings: [] }), {})
})

test('Light levels follow the published curve, cooldown filters, and rewards', () => {
  assert.equal(xpForLevel(0), 0)
  assert.equal(xpForLevel(1), 100)
  assert.equal(xpForLevel(2), 255)
  assert.equal(levelFromXp(99), 0)
  assert.equal(levelFromXp(100), 1)
  assert.equal(levelFromXp(254), 1)
  assert.deepEqual(progress(130), { level: 1, current: 30, needed: 155 })
  assert.equal(rollXp({ minXp: 15, maxXp: 25 }, () => 0), 15)
  assert.equal(rollXp({ minXp: 15, maxXp: 25 }, () => 0.9999), 25)
  const settings = { ...defaultCommunity().levels, enabled: true, ignoredChannelIds: [channel], ignoredRoleIds: [role] }
  assert.equal(earnsXp(settings, '1300000000000000009', null, []), true)
  assert.equal(earnsXp(settings, channel, null, []), false)
  assert.equal(earnsXp(settings, '1300000000000000009', channel, []), false, 'threads inherit the parent channel')
  assert.equal(earnsXp(settings, '1300000000000000009', null, [role]), false)
  assert.equal(earnsXp({ ...settings, enabled: false }, '1300000000000000009', null, []), false)
  const rewards = [{ level: 5, roleId: 'a' }, { level: 10, roleId: 'b' }, { level: 20, roleId: 'c' }]
  assert.deepEqual(rewardChanges({ rewards, keepRewards: true }, 12, []), { add: ['a', 'b'], remove: [] })
  assert.deepEqual(rewardChanges({ rewards, keepRewards: false }, 12, ['a']), { add: ['b'], remove: ['a'] })
  assert.deepEqual(rewardChanges({ rewards, keepRewards: false }, 12, ['b']), { add: [], remove: [] }, 'repeat run changes nothing')
  assert.deepEqual(rewardChanges({ rewards, keepRewards: true }, 3, []), { add: [], remove: [] })
})

test('ticket buttons, overwrites and Components V2 payloads', () => {
  assert.deepEqual(parseTicketCustomId('prism:ticket:open'), { action: 'open' })
  assert.deepEqual(parseTicketCustomId('prism:ticket:close:42'), { action: 'close', ticketId: '42' })
  assert.equal(parseTicketCustomId('prism:ticket:delete:42'), null)
  assert.equal(parseTicketCustomId('prism:ticket:claim:0'), null)
  const open = ticketOverwrites({ guildId, botId: '1300000000000000010', ownerId: '1300000000000000011', staffRoleId: role, closed: false })
  assert.equal(open[0]!.deny, String(1n << 10n), '@everyone cannot view')
  assert.notEqual(open[3]!.allow, '0', 'owner can view while open')
  const closed = ticketOverwrites({ guildId, botId: '1300000000000000010', ownerId: '1300000000000000011', staffRoleId: role, closed: true })
  assert.equal(closed[3]!.deny, String(1n << 10n), 'owner loses access when closed')
  assert.equal(ticketChannelName('Ünïcode Name!!', '7'), 'ticket-unicode-name-7')
  assert.equal(ticketChannelName('ไทย', '7'), 'ticket-member-7')
  const panel = panelPayload({ title: 'Help', message: 'Press', buttonLabel: 'Open' })
  assert.equal(panel.flags, 1 << 15)
  assert.equal(JSON.stringify(panel).includes('"content"'), true)
  assert.equal('content' in panel, false, 'Components V2 messages carry no top-level content')
  const welcome = ticketWelcomePayload({ ticketId: '7', ownerId: '1300000000000000011', staffRoleId: role, status: 'claimed', claimedBy: '1300000000000000012' })
  assert.deepEqual(welcome.allowed_mentions, { users: ['1300000000000000011'], roles: [] }, 'staff are pinged only while unclaimed')
})

test('transcripts keep text from content, embeds and Components V2 without attachment URLs', () => {
  const raw = {
    id: '1300000000000000020', timestamp: '2026-12-03T10:00:00.000Z', content: 'Hello', author: { id: '1300000000000000011', username: 'member', global_name: 'Member' },
    embeds: [{ title: 'Embed', description: 'Body' }], attachments: [{ filename: 'log.txt', size: 2048, url: 'https://cdn.discordapp.com/x?ex=signed' }],
    components: [{ type: 17, components: [{ type: 10, content: 'V2 text' }, { type: 9, components: [{ type: 10, content: 'Section' }] }] }],
  }
  const message = transcriptMessage(raw)!
  assert.equal(message.author, 'Member')
  assert.deepEqual(message.components, ['V2 text', 'Section'])
  assert.deepEqual(message.attachments, [{ name: 'log.txt', size: 2048 }])
  assert.equal(JSON.stringify(message).includes('cdn.discordapp.com'), false)
  assert.equal(transcriptMessage({ id: 'x' }), null)
  assert.deepEqual(componentText([{ type: 10, content: 'a' }, null, 'b']), ['a'])
  const transcript = buildTranscript({ ticketId: '7', guildId, channelName: 't', ownerId: '1', closedBy: '2', openedAt: '', closedAt: '' },
    [[{ ...raw, id: '1300000000000000022' }, raw], [{ broken: true }]], false)
  assert.deepEqual(transcript.messages.map(item => item.id), ['1300000000000000020', '1300000000000000022'], 'oldest first, invalid rows dropped')
  assert.equal(buildTranscript({ ticketId: '7', guildId, channelName: 't', ownerId: '1', closedBy: '2', openedAt: '', closedAt: '' }, [], false).messages.length, 0)
})

test('transcript links are bound to the guild, ticket and viewer and expire after 60 seconds', () => {
  const now = Date.UTC(2026, 11, 3)
  const { url } = signTranscriptLink('https://prism.test', secret, guildId, '7', role, now)
  const params = new URL(url).searchParams
  assert.deepEqual(verifyTranscriptLink(secret, '7', params, now + 30_000), { guildId, ticketId: '7', viewerId: role })
  assert.equal(verifyTranscriptLink(secret, '7', params, now + 61_000), null, 'expired')
  assert.equal(verifyTranscriptLink(secret, '8', params, now), null, 'other ticket')
  assert.equal(verifyTranscriptLink('c3'.repeat(32), '7', params, now), null, 'other secret')
  const tampered = new URLSearchParams(params)
  tampered.set('guild', '1300000000000000099')
  assert.equal(verifyTranscriptLink(secret, '7', tampered, now), null, 'other guild')
  const otherViewer = new URLSearchParams(params)
  otherViewer.set('viewer', '1300000000000000098')
  assert.equal(verifyTranscriptLink(secret, '7', otherViewer, now), null, 'other viewer')
  const longLived = new URLSearchParams(params)
  longLived.set('expires', String(Math.floor(now / 1000) + 3600))
  assert.equal(verifyTranscriptLink(secret, '7', longLived, now), null, 'cannot extend the expiry')
})

test('community posts validate input, and payloads never ping', () => {
  const now = Date.UTC(2026, 11, 3)
  const poll = { kind: 'poll', requestId: 'req-12345678', channelId: channel, question: 'Best?', answers: ['A', 'B'], hours: 24, multiselect: false }
  assert.ok(parseCommunityPost(poll, now))
  assert.equal(parseCommunityPost({ ...poll, answers: ['A'] }, now), null)
  assert.equal(parseCommunityPost({ ...poll, answers: ['A', 'a'] }, now), null, 'duplicate answers')
  assert.equal(parseCommunityPost({ ...poll, hours: 769 }, now), null)
  assert.equal(parseCommunityPost({ ...poll, requestId: 'bad id' }, now), null)
  const payload = pollPayload(parseCommunityPost(poll, now) as never, postNonce(guildId, 'poll', 'req-12345678'))
  assert.equal(payload.enforce_nonce, true)
  assert.equal(payload.nonce.length, 25)
  assert.equal(postNonce(guildId, 'poll', 'req-12345678'), payload.nonce, 'same request → same nonce')
  const event = { kind: 'event', requestId: 'req-12345678', name: 'Movie night', description: '', location: 'Online', channelId: null,
    startsAt: new Date(now + 3_600_000).toISOString(), endsAt: new Date(now + 7_200_000).toISOString() }
  assert.equal((eventPayload(parseCommunityPost(event, now) as never) as { entity_type: number }).entity_type, 3)
  assert.equal(parseCommunityPost({ ...event, endsAt: null }, now), null, 'external events need an end')
  assert.equal(parseCommunityPost({ ...event, startsAt: new Date(now - 1000).toISOString() }, now), null, 'not in the past')
  assert.equal(parseCommunityPost({ ...event, channelId: channel }, now), null, 'one place only')
  assert.ok(parseCommunityPost({ ...event, location: null, channelId: channel, endsAt: null }, now))
  const giveaway = { kind: 'giveaway', requestId: 'req-12345678', channelId: channel, prize: 'Nitro', winners: 2, minutes: 60, requiredRoleId: null }
  assert.ok(parseCommunityPost(giveaway, now))
  assert.equal(parseCommunityPost({ ...giveaway, winners: 21 }, now), null)
  assert.ok(parseCommunityPost({ kind: 'giveaway-end', giveawayId: '5' }, now))
  assert.equal(parseCommunityPost({ kind: 'giveaway-end', giveawayId: '5', extra: 1 }, now), null)
  const view = { id: '5', prize: 'Nitro', winners: 2, endsAt: new Date(now).toISOString(), requiredRoleId: null, status: 'ended' as const, winnerIds: ['1300000000000000030'], entries: 3 }
  const ended = giveawayPayload(view)
  assert.deepEqual(ended.allowed_mentions, { parse: [] })
  assert.equal(JSON.stringify(ended).includes('"disabled":true'), true, 'button disabled after the draw')
  assert.deepEqual(winnerAnnouncement(view, 1, guildId).allowed_mentions, { users: ['1300000000000000030'] }, 'only winners are pinged')
  assert.notEqual(winnerAnnouncement(view, 1, guildId).nonce, winnerAnnouncement(view, 2, guildId).nonce, 'a reroll posts a new announcement')
})

// ---------- Interaction routing ----------

const { publicKey, privateKey } = generateKeyPairSync('ed25519')
const publicKeyHex = publicKey.export({ format: 'der', type: 'spki' }).subarray(-32).toString('hex')
const timestamp = Math.floor(Date.now() / 1000)

function request(payload: unknown) {
  const body = JSON.stringify(payload)
  const signature = sign(null, Buffer.from(String(timestamp) + body), privateKey).toString('hex')
  return new Request('https://example.com/api/discord/interactions', {
    method: 'POST', headers: { 'x-signature-ed25519': signature, 'x-signature-timestamp': String(timestamp) }, body,
  })
}

function options(community?: Parameters<typeof handleInteraction>[1]['community']) {
  const scheduled: (() => Promise<void>)[] = []
  const edits: unknown[] = []
  return {
    scheduled, edits,
    value: {
      publicKeyHex, applicationId: '123', now: () => timestamp * 1000, community,
      schedule: (job: () => Promise<void>) => { scheduled.push(job) },
      edit: async (_target: unknown, body: unknown) => { edits.push(body) },
    },
  }
}

const base = { id: '101', application_id: '123', token: 'token_a', guild_id: guildId }

test('ticket and giveaway buttons defer privately and report the result', async () => {
  const calls: string[] = []
  const c = options({ component: async customId => { calls.push(customId); return 'done' }, command: async () => null })
  const response = await handleInteraction(request({ ...base, type: 3, data: { custom_id: 'prism:ticket:open', component_type: 2 } }), c.value)
  assert.deepEqual(await response.json(), { type: 5, data: { flags: 64 } })
  await c.scheduled[0]!()
  assert.deepEqual(calls, ['prism:ticket:open'])
  assert.deepEqual(c.edits, [{ content: 'done', allowed_mentions: { parse: [] } }])
  const missing = options()
  const unavailable = await handleInteraction(request({ ...base, type: 3, data: { custom_id: 'prism:giveaway:5', component_type: 2 } }), missing.value)
  assert.equal((await unavailable.json()).data.flags, 64, 'without the database the button answers privately')
  assert.equal(missing.scheduled.length, 0)
})

test('custom commands reply with the configured visibility and run role work afterwards', async () => {
  let after = 0
  const c = options({ component: async () => 'x', command: async name => name === 'rules'
    ? { content: 'Be kind', private: false, after: async () => { after++ } } : name === 'rank' ? { content: 'Level 1', private: true } : null })
  const rules = await (await handleInteraction(request({ ...base, type: 2, data: { type: 1, name: 'rules' } }), c.value)).json()
  assert.deepEqual(rules, { type: 4, data: { content: 'Be kind', allowed_mentions: { parse: [] } } })
  await c.scheduled[0]!()
  assert.equal(after, 1)
  const rank = await (await handleInteraction(request({ ...base, type: 2, data: { type: 1, name: 'rank' } }), c.value)).json()
  assert.equal(rank.data.flags, 64)
  const unknown = await (await handleInteraction(request({ ...base, type: 2, data: { type: 1, name: 'nope' } }), c.value)).json()
  assert.equal(unknown.data.flags, 64, 'unknown commands get the private unsupported reply')
  const ping = await (await handleInteraction(request({ ...base, type: 2, data: { type: 1, name: 'ping' } }), c.value)).json()
  assert.match(ping.data.content, /Pong/, 'built-in commands are unchanged')
})

test('custom slash commands keep legacy access and enforce both configured lists', () => {
  const legacy = { name: 'rules', description: 'Show rules', response: 'Be kind.', private: false, roleId: null }
  const command = { ...legacy, access: { channels: [channel], roles: [role] } }
  const settings = readCommunity({ customCommands: [legacy, { ...command, name: 'restricted' }] })
  assert.deepEqual(settings.customCommands, [legacy, { ...command, name: 'restricted' }])
  assert.equal(canRunCustomCommand(legacy, guildId, []), true)
  assert.equal(canRunCustomCommand(command, channel, [role]), true)
  assert.equal(canRunCustomCommand(command, guildId, [role]), false)
  assert.equal(canRunCustomCommand(command, channel, []), false)
  for (const access of [{ channels: [channel, channel], roles: [] }, { channels: [], roles: ['not-a-role'] }, { channels: [] }, null]) {
    assert.equal(parseCommunityChange({ module: 'customCommands', settings: [{ ...legacy, access }] }), null)
  }
})
