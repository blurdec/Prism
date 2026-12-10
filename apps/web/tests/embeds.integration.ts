import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { NextRequest } from 'next/server.js'
import { GET, PUT } from '../app/api/embeds/route'
import { GET as channels } from '../app/api/embeds/channels/route'
import { POST } from '../app/api/embeds/send/route'
import { forgetDiscordIdentity } from '../lib/dashboard/discord'
import { discordOAuthConfig } from '../lib/dashboard/config'
import { cookieName, seal } from '../lib/dashboard/session'
import { listVisibleGuildChannels } from '../lib/notifications/discord'
import { embedMessagePayload, parseEmbedInput, parseEmbedSendInput, webhookMessagePayload } from '../lib/embeds/template'

const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1100000000000000001'
const actorId = '1100000000000000002'
const channelId = '1100000000000000003'
const hiddenChannel = '1100000000000000004'
const botId = '1100000000000000005'
const requestId = '53db761c-0757-45e9-988f-9fb2869ee372'
const input = { guildId, channelId, template: { content: '@everyone', title: 'ทดสอบ', description: '', color: '#818cf8' } }
Object.assign(process.env, {
  DISCORD_APPLICATION_ID: botId,
  DISCORD_CLIENT_SECRET: 'fixture-embeds-secret',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DASHBOARD_SESSION_SECRET: 'd4'.repeat(32),
  DISCORD_BOT_TOKEN: 'fixture-embeds-bot',
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
})
const auth = discordOAuthConfig()
assert.ok(auth)
const session = seal(auth, 'session', { accessToken: 'fixture-embeds-account', expiresAt: Math.floor(Date.now() / 1000) + 3_600 })
const sessionHeader = `${cookieName(auth, 'session')}=${session}`
const api = origin + '/api/embeds'

test('accepts only the embed fields and a v4 request ID with safe Discord mentions', () => {
  assert.deepEqual(parseEmbedInput(input), input)
  assert.deepEqual(parseEmbedSendInput({ ...input, requestId }), { ...input, requestId, sender: null, image: '' })
  assert.equal(parseEmbedSendInput({ ...input, requestId: 'skip-idempotency' }), null)
  assert.equal(parseEmbedInput({ ...input, webhookUrl: 'https://example.invalid' }), null)
  assert.equal(parseEmbedInput({ ...input, template: { ...input.template, title: '\0' } }), null)
  const payload = embedMessagePayload(input.template, 'unique')
  assert.deepEqual(payload.allowed_mentions, { parse: [] })
  assert.equal(payload.nonce, 'unique')
  assert.equal(payload.enforce_nonce, true)
  assert.equal(payload.embeds?.[0]?.color, 0x818cf8)
})

test('webhook posts take a safe name, https pictures and keep mentions off', () => {
  const sender = { name: 'ร้านของฉัน', avatar: 'https://example.com/logo.png' }
  const image = 'https://example.com/product.png'
  assert.deepEqual(parseEmbedSendInput({ ...input, requestId, sender, image }), { ...input, requestId, sender, image })
  for (const bad of [{ name: 'Discord Shop', avatar: '' }, { name: '', avatar: '' }, { name: 'x'.repeat(81), avatar: '' },
    { name: 'Shop', avatar: 'http://example.com/a.png' }, { name: 'Shop' }]) {
    assert.equal(parseEmbedSendInput({ ...input, requestId, sender: bad }), null, JSON.stringify(bad))
  }
  assert.equal(parseEmbedSendInput({ ...input, requestId, image: 'javascript:alert(1)' }), null)
  const hook = webhookMessagePayload(input.template, sender, image)
  assert.equal(hook.username, 'ร้านของฉัน')
  assert.equal(hook.avatar_url, sender.avatar)
  assert.deepEqual(hook.allowed_mentions, { parse: [] })
  assert.equal('nonce' in hook, false)
  assert.deepEqual(hook.embeds?.[0]?.image, { url: image })
  assert.equal('avatar_url' in webhookMessagePayload(input.template, { name: 'Shop', avatar: '' }), false)
})

test('requires a signed Discord session and same-origin mutations before outbound calls', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected outbound request') })
  assert.equal((await GET(new NextRequest(`${api}?guildId=${guildId}`))).status, 401)
  assert.equal((await channels(new NextRequest(`${api}/channels?guildId=${guildId}`))).status, 401)
  assert.equal((await POST(new NextRequest(api + '/send', { method: 'POST', headers: { Cookie: sessionHeader } }))).status, 403)
  assert.equal((await PUT(new NextRequest(api, { method: 'PUT', headers: { Cookie: sessionHeader, Origin: origin } }))).status, 415)
  assert.equal((await POST(new NextRequest(api + '/send', {
    method: 'POST', headers: { Cookie: sessionHeader, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, requestId: 'bad' }),
  }))).status, 400)
  assert.equal((await GET(new NextRequest(`${api}?guildId=${guildId}&guildId=${guildId}`, { headers: { Cookie: sessionHeader } }))).status, 400)
})

test('limits the channel selector to channels the signed-in manager and bot can use', async t => {
  const viewSendEmbed = (1n << 10n) | (1n << 11n) | (1n << 14n)
  const discordFixture: Record<string, unknown> = {
    '/api/v10/users/@me': { id: actorId, username: 'fixture' },
    '/api/v10/users/@me/guilds': [{ id: guildId, name: 'Fixture', permissions: '32' }],
    [`/api/v10/guilds/${guildId}`]: { owner_id: hiddenChannel },
    [`/api/v10/guilds/${guildId}/roles`]: [{ id: guildId, permissions: String(viewSendEmbed) }],
    [`/api/v10/guilds/${guildId}/members/${actorId}`]: { roles: [] },
    [`/api/v10/guilds/${guildId}/members/${botId}`]: { roles: [] },
    [`/api/v10/guilds/${guildId}/channels`]: [
      { id: channelId, name: 'public', type: 0, permission_overwrites: [] },
      { id: hiddenChannel, name: 'restricted', type: 0, permission_overwrites: [{ id: actorId, type: 1, deny: '16384', allow: '0' }] },
      { id: '1100000000000000006', name: 'voice', type: 2, permission_overwrites: [] },
    ],
    [`/api/v10/channels/${hiddenChannel}`]: { guild_id: '1100000000000000007', type: 0, permission_overwrites: [] },
  }
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
    const path = new URL(String(url)).pathname
    if (Object.hasOwn(discordFixture, path)) return Response.json(discordFixture[path])
    throw new Error('Unexpected mocked Discord path: ' + path)
  })
  const selected = await channels(new NextRequest(`${api}/channels?guildId=${guildId}`, { headers: { Cookie: sessionHeader } }))
  assert.equal(selected.status, 200)
  assert.deepEqual(await selected.json(), { channels: [{ id: channelId, name: 'public' }] })
  const wrongGuild = await GET(new NextRequest(`${api}?guildId=${hiddenChannel}`, { headers: { Cookie: sessionHeader } }))
  assert.equal(wrongGuild.status, 403)
  const wrongChannel = await POST(new NextRequest(api + '/send', {
    method: 'POST', headers: { Cookie: sessionHeader, Origin: origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...input, channelId: hiddenChannel, requestId }),
  }))
  assert.equal(wrongChannel.status, 400)
  assert.deepEqual(await wrongChannel.json(), { code: 'invalid_channel' })
})

test('the server directory shows voice channels and respects both Discord channel visibility checks', async t => {
  const view = String(1n << 10n)
  const role = { id: guildId, permissions: view }
  const hide = (id: string) => ({ id, type: 1, deny: view, allow: '0' })
  const voice = { id: channelId, name: 'Voice', type: 2 }
  const fixture: Record<string, unknown> = {
    [`/api/v10/guilds/${guildId}`]: { owner_id: '1100000000000000099' },
    [`/api/v10/guilds/${guildId}/roles`]: [role],
    [`/api/v10/guilds/${guildId}/members/${actorId}`]: { roles: [] },
    [`/api/v10/guilds/${guildId}/members/${botId}`]: { roles: [] },
    [`/api/v10/guilds/${guildId}/channels`]: [
      { ...voice, permission_overwrites: [] },
      { id: hiddenChannel, name: 'Hidden from viewer', type: 0, permission_overwrites: [hide(actorId)] },
      { id: '1100000000000000006', name: 'Hidden from Prism', type: 0, permission_overwrites: [hide(botId)] },
    ],
  }

  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request) => {
    const path = new URL(String(url)).pathname
    if (Object.hasOwn(fixture, path)) return Response.json(fixture[path])
    throw new Error('Unexpected mocked Discord path: ' + path)
  })
  assert.deepEqual(await listVisibleGuildChannels({ discordBotId: botId, discordBotToken: 'fixture' }, guildId, actorId), [{ ...voice, parentId: null }])
})


test('drafts opt into expansion, and retries restore sent deliveries after a server rename', { skip: !process.env.PRISM_TEST_DATABASE_URL }, async t => {
  const databaseUrl = process.env.PRISM_TEST_DATABASE_URL
  assert.ok(databaseUrl)
  const previousUrl = process.env.SUPABASE_DATABASE_URL
  process.env.SUPABASE_DATABASE_URL = databaseUrl
  t.after(() => { if (previousUrl) process.env.SUPABASE_DATABASE_URL = previousUrl })
  let name = 'A'
  const sent: ReturnType<typeof embedMessagePayload>[] = []
  const fixture: Record<string, unknown> = {
    '/api/v10/users/@me': { id: actorId, username: 'fixture' },
    [`/api/v10/guilds/${guildId}`]: { owner_id: actorId },
    [`/api/v10/guilds/${guildId}/roles`]: [{ id: guildId, permissions: String((1n << 10n) | (1n << 11n) | (1n << 14n)) }],
    [`/api/v10/guilds/${guildId}/members/${actorId}`]: { roles: [] },
    [`/api/v10/guilds/${guildId}/members/${botId}`]: { roles: [] },
    [`/api/v10/channels/${channelId}`]: { guild_id: guildId, name: 'public', type: 0, permission_overwrites: [] },
  }
  t.mock.method(globalThis, 'fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const path = new URL(String(url)).pathname
    if (path === '/api/v10/users/@me/guilds') return Response.json([{ id: guildId, name, permissions: '32' }])
    if (path === `/api/v10/channels/${channelId}/messages`) {
      sent.push(JSON.parse(String(init?.body)))
      return Response.json({ id: '1100000000000000090' })
    }
    if (Object.hasOwn(fixture, path)) return Response.json(fixture[path])
    throw new Error('Unexpected mocked Discord path: ' + path)
  })
  const accessToken = 'fixture-embeds-variables-account'
  const freshSession = seal(auth, 'session', {
    accessToken,
    expiresAt: Math.floor(Date.now() / 1000) + 3_600,
  })
  const headers = { Cookie: `${cookieName(auth, 'session')}=${freshSession}`, Origin: origin, 'Content-Type': 'application/json' }
  const send = (delivery: object) => POST(new NextRequest(api + '/send', { method: 'POST', headers, body: JSON.stringify(delivery) }))
  const draft = { ...input, template: { ...input.template, title: 'x'.repeat(240) + '{server.name}', description: '{channel.link}' } }
  const enabled = { ...draft, variablesEnabled: true }
  assert.equal((await PUT(new NextRequest(api, { method: 'PUT', headers, body: JSON.stringify(enabled) }))).status, 200)
  const read = await GET(new NextRequest(`${api}?guildId=${guildId}`, { headers }))
  assert.deepEqual(await read.json(), { embed: enabled })

  const delivery = { ...enabled, requestId: randomUUID() }
  assert.equal((await send(delivery)).status, 200)
  assert.equal(sent[0]?.embeds?.[0]?.title, 'x'.repeat(240) + 'A')
  assert.equal(sent[0]?.embeds?.[0]?.description, `https://discord.com/channels/${guildId}/${channelId}`)
  name = 'A much longer server name'
  forgetDiscordIdentity(accessToken)
  assert.deepEqual(await (await send(delivery)).json(), { messageId: '1100000000000000090' })
  const freshDelivery = { ...enabled, requestId: randomUUID() }
  assert.deepEqual(await (await send(freshDelivery)).json(), { code: 'expanded_message_invalid' })
  assert.equal(sent.length, 1)
  name = 'A'
  forgetDiscordIdentity(accessToken)
  assert.equal((await send(freshDelivery)).status, 200)
  assert.equal((await send({ ...draft, requestId: randomUUID() })).status, 200)
  assert.equal(sent[2]?.embeds?.[0]?.title, draft.template.title)
  assert.equal(sent[2]?.embeds?.[0]?.description, '{channel.link}')
})
