import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sendDiscordNotification, unconfirmedRetry } from '../lib/notifications/discord'

const bot = { discordBotId: '1100000000000000001', discordBotToken: 'fixture' }
const delivery = { guildId: '1100000000000000002', streamId: 'stream-1', channelId: '1100000000000000003' }
const template = { content: '{streamer} is live', title: '', description: '', color: '#9146ff' }
const variables = { streamer: 'Ari', twitchLogin: 'ari', url: 'https://www.twitch.tv/ari', title: '', game: '' }

test('unconfirmed sends retry twice with growing waits, then stop', () => {
  assert.deepEqual(unconfirmedRetry(1), { state: 'pending', retryAfter: 20 })
  assert.deepEqual(unconfirmedRetry(2), { state: 'pending', retryAfter: 40 })
  assert.deepEqual(unconfirmedRetry(3), { state: 'uncertain' })
})

test('Discord 5xx and network errors are retried with the same nonce; 4xx is final', async t => {
  const nonces: string[] = []
  let reply: () => Response = () => new Response(null, { status: 503 })
  t.mock.method(globalThis, 'fetch', async (_url: unknown, init?: RequestInit) => {
    nonces.push(JSON.parse(String(init?.body)).nonce)
    return reply()
  })
  assert.deepEqual(await sendDiscordNotification(bot, { ...delivery, attempts: 1 }, template, variables), { state: 'pending', retryAfter: 20 })
  reply = () => { throw new TypeError('network') }
  assert.deepEqual(await sendDiscordNotification(bot, { ...delivery, attempts: 2 }, template, variables), { state: 'pending', retryAfter: 40 })
  reply = () => Response.json({ id: '1100000000000000009' })
  assert.deepEqual(await sendDiscordNotification(bot, { ...delivery, attempts: 3 }, template, variables), { state: 'sent', discordMessageId: '1100000000000000009' })
  assert.equal(new Set(nonces).size, 1, 'every attempt reuses one nonce, so Discord never posts twice')
  reply = () => new Response(null, { status: 403 })
  assert.deepEqual(await sendDiscordNotification(bot, { ...delivery, attempts: 1 }, template, variables), { state: 'failed' })
})
