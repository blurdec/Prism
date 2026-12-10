import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildBotInviteUrl, createInviteAttempt, inviteOrigin, parseInviteAttempt, readInviteCallback } from '../lib/discord/invite'
import { permissionBits } from '../lib/discord/permissions'

const origin = 'https://prism-bot-community.vercel.app'
const state = 'x'.repeat(43)
const verifier = 'z'.repeat(43)
const guildId = '1100000000000000002'
const options = { origin, state, challenge: 'y'.repeat(43) }

test('Discord invite uses the application ID, guild install and minimum module permissions', () => {
  const invite = buildBotInviteUrl('1100000000000000001', { ...options, guildId })
  assert.ok(invite)
  assert.equal(invite.origin + invite.pathname, 'https://discord.com/oauth2/authorize')
  assert.equal(invite.searchParams.get('client_id'), '1100000000000000001')
  assert.equal(invite.searchParams.get('scope'), 'bot applications.commands identify guilds')
  assert.equal(invite.searchParams.get('response_type'), 'code')
  assert.equal(invite.searchParams.get('redirect_uri'), `${origin}/api/auth/callback/discord`)
  assert.equal(invite.searchParams.get('state'), state)
  assert.equal(invite.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(invite.searchParams.get('guild_id'), guildId)
  assert.equal(invite.searchParams.get('disable_guild_select'), 'true')
  assert.equal(invite.searchParams.get('integration_type'), '0')
  const mask = BigInt(invite.searchParams.get('permissions') ?? '0')
  assert.equal(mask, 580817876282576n)
  for (const key of ['VIEW_CHANNEL','SEND_MESSAGES','CONNECT','SPEAK','MANAGE_CHANNELS','MANAGE_ROLES'] as const) {
    assert.notEqual(mask & permissionBits[key], 0n)
  }
  assert.equal(mask & ((1n << 3n) | permissionBits.KICK_MEMBERS | permissionBits.BAN_MEMBERS | permissionBits.MODERATE_MEMBERS), 0n)
})

test('discord invite rejects invalid application IDs', () => {
  for (const value of [undefined, '', '0', 'https://example.com', '18446744073709551616', 123]) {
    assert.equal(buildBotInviteUrl(value, options), null)
  }
})

test('invite origin accepts only production, non-Vercel loopback and explicitly registered HTTPS origins', t => {
  const environment = process.env.VERCEL_ENV
  t.after(() => {
    if (environment === undefined) delete process.env.VERCEL_ENV
    else process.env.VERCEL_ENV = environment
  })
  process.env.VERCEL_ENV = 'development'
  assert.equal(inviteOrigin(origin), origin)
  assert.equal(inviteOrigin('http://127.0.0.1:3000'), 'http://127.0.0.1:3000')
  assert.equal(inviteOrigin('https://staging.example.com', 'https://staging.example.com/api/auth/callback'), 'https://staging.example.com')
  assert.equal(inviteOrigin('http://staging.example.com', 'http://staging.example.com/api/auth/callback'), null)
  assert.equal(inviteOrigin('https://prism-bot-community.vercel.app.evil.example'), null)
  process.env.VERCEL_ENV = 'production'
  assert.equal(inviteOrigin('http://127.0.0.1:3000'), null)
})

test('invite callback requires valid state, code and guild bound to the original cookie', () => {
  const makeParams = () => new URLSearchParams({ state, code: 'abc', guild_id: guildId })
  const now = 1_800_000_000
  const cookie = createInviteAttempt({ state, verifier, guildId, locale: 'en', now })
  assert.deepEqual(readInviteCallback(makeParams(), cookie, now), { code: 'abc', guildId, verifier, locale: 'en' })
  const wrongState = makeParams()
  wrongState.set('state', 'a'.repeat(43))
  assert.equal(readInviteCallback(wrongState, cookie, now), null)
  const wrongGuild = makeParams()
  wrongGuild.set('guild_id', '12345')
  assert.equal(readInviteCallback(wrongGuild, cookie, now), null)
  const duplicateCode = makeParams()
  duplicateCode.append('code', 'abc')
  assert.equal(readInviteCallback(duplicateCode, cookie, now), null)
  const wrongIss = makeParams()
  wrongIss.set('iss', 'https://wrong.example')
  assert.equal(readInviteCallback(wrongIss, cookie, now), null)
  assert.equal(readInviteCallback(makeParams(), undefined, now), null)
  assert.equal(readInviteCallback(makeParams(), cookie, now + 600), null)
  assert.equal(parseInviteAttempt(cookie + '.extra', now), null)
  assert.equal(parseInviteAttempt(cookie.replace('.en.', '.de.'), now), null)
  assert.equal(parseInviteAttempt(cookie, now - 100), null)
})

test('install attempts preserve Thai and keep Discord guild selection when no guild is specified', () => {
  const now = 1_800_000_000
  const cookie = createInviteAttempt({ state, verifier, locale: 'th', now })
  const parameters = new URLSearchParams({ state, code: 'abc', guild_id: guildId, locale: 'en' })
  assert.deepEqual(readInviteCallback(parameters, cookie, now), { code: 'abc', guildId, verifier, locale: 'th' })
})

test('popup flag is preserved in invite state without weakening validation', () => {
  const now = 1_800_000_000
  const cookie = createInviteAttempt({ state, verifier, guildId, locale: 'en', now, popup: true })
  assert.equal(parseInviteAttempt(cookie, now)?.popup, true)
  assert.equal(parseInviteAttempt(cookie + '.extra', now), null)
  assert.equal(parseInviteAttempt(cookie.replace('.popup', '.bad'), now), null)
})
