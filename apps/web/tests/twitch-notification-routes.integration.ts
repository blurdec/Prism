import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { POST } from '../app/api/webhooks/twitch/route'
import { GET, PUT } from '../app/api/notifications/route'
import { GET as drain } from '../app/api/notifications/drain/route'
import { siteUrl } from '../lib/site-metadata'
import { discordNotificationPayload } from '../lib/notifications/discord'

const signatureSecret = 'fixture-eventsub-signature-key'
const origin = siteUrl.origin
const endpoint = origin + '/api/webhooks/twitch'
Object.assign(process.env, {
  SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
  DISCORD_APPLICATION_ID: '1100000000000000001',
  DISCORD_CLIENT_SECRET: 'test-fixture',
  DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
  DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
  DISCORD_BOT_TOKEN: 'fixture-bot',
  TWITCH_CLIENT_ID: 'fixture-app',
  TWITCH_CLIENT_SECRET: 'fixture-secret',
  TWITCH_EVENTSUB_SECRET: signatureSecret,
  CRON_SECRET: 'fixture-cron',
})

function challenge(callback = endpoint, status = 'webhook_callback_verification_pending', key = signatureSecret) {
  const id = 'known-message-id'
  const timestamp = new Date().toISOString()
  const challenge = 'deliver-this-exact-value'
  const body = JSON.stringify({ challenge, subscription: {
    id: 'abcdfb11-2222-3333-4444-123456789abc',
    type: 'stream.online', version: '1', status,
    condition: { broadcaster_user_id: '125' }, transport: { method: 'webhook', callback },
  } })
  const signature = createHmac('sha256', key).update(id).update(timestamp).update(body).digest('hex')
  return new Request(endpoint, {
    method: 'POST', body, headers: {
      'twitch-eventsub-message-id': id,
      'twitch-eventsub-message-timestamp': timestamp,
      'twitch-eventsub-message-type': 'webhook_callback_verification',
      'twitch-eventsub-message-signature': 'sha256=' + signature,
    },
  })
}

test('returns the signed Twitch challenge unwrapped and validates subscription scope', async () => {
  const result = await POST(challenge())
  assert.equal(result.status, 200)
  assert.match(result.headers.get('content-type') ?? '', /^text\/plain/)
  assert.equal(await result.text(), 'deliver-this-exact-value')
  assert.equal((await POST(challenge(endpoint, undefined, 'wrong-key'))).status, 403)
  assert.equal((await POST(challenge('https://example.com/api/webhooks/twitch'))).status, 400)
  assert.equal((await POST(challenge(endpoint, 'enabled'))).status, 400)
})

test('notification settings and delivery queue are unavailable to unauthenticated callers', async () => {
  const url = origin + '/api/notifications?guildId=1100000000000000002'
  assert.equal((await GET(new NextRequest(url))).status, 401)
  assert.equal((await PUT(new NextRequest(url, { method: 'PUT' }))).status, 403)
  const sameOrigin = await PUT(new NextRequest(url, { method: 'PUT', headers: { Origin: origin, 'Accept-Language': 'en-US' } }))
  assert.equal(sameOrigin.status, 401)
  assert.equal(sameOrigin.headers.get('Content-Language'), 'en')
  assert.equal((await drain(new Request(origin + '/api/notifications/drain'))).status, 401)
})

test('renders embeds with explicit empty mentions and a stable guarded nonce', () => {
  const payload = discordNotificationPayload(
    { content: '@everyone {streamer}', title: '{title}', description: '{game}', color: '#818cf8' },
    { streamer: 'Name_[x]', title: 'Live', game: 'Music', twitchLogin: 'creator', url: 'https://www.twitch.tv/creator' },
    'idempotent-key',
  )
  assert.equal(payload?.content, '@everyone Name\\_\\[x\\]')
  assert.equal(payload?.embeds?.[0]?.color, 0x818cf8)
  assert.deepEqual(payload?.allowed_mentions, { parse: [] })
  assert.equal(payload?.nonce, 'idempotent-key')
  assert.equal(payload?.enforce_nonce, true)
})
