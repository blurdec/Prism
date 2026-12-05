import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import test from 'node:test'
import { NextRequest } from 'next/server.js'
import { DELETE, GET } from '../app/api/notifications/route'
import { POST } from '../app/api/webhooks/tiktok/route'
import { liveUrl, parseExternalRule, sourceId } from '../lib/notifications/platforms'
import { parseTikTokRelay, verifyTikTokRelay } from '../lib/notifications/tiktok-relay'
import { parseYouTubeLiveVideo } from '../lib/notifications/youtube'

const source = 'UC' + 'x'.repeat(22)
const secret = 'c1'.repeat(32)
const origin = 'https://prism-bot-community.vercel.app'
const guildId = '1100000000000000001'
const rule = {
  guildId, channelId: '1100000000000000002', enabled: true,
  template: { content: '{streamer}', title: '', description: '{url}', color: '#a78bfa' },
}

test('accepts distinct notification sources and generates canonical live URLs', () => {
  assert.deepEqual(parseExternalRule({ ...rule, platform: 'youtube', source }), { ...rule, platform: 'youtube', source, uploads: false })
  assert.equal(parseExternalRule({ ...rule, platform: 'youtube', source, uploads: true })?.uploads, true)
  assert.equal(parseExternalRule({ ...rule, platform: 'tiktok', source: 'prism.live', uploads: true }), null, 'upload alerts are YouTube only')
  assert.equal(liveUrl({ platform: 'youtube', source, streamId: 'up-12345678901' }), 'https://www.youtube.com/watch?v=12345678901')
  assert.equal(parseExternalRule({ ...rule, platform: 'tiktok', source: '@Prism.Live' })?.source, 'prism.live')
  for (const invalid of ['https://sample.com', 'user.', '../creator', 'foo/bar']) assert.equal(sourceId('tiktok', invalid), null)
  assert.equal(sourceId('youtube', '@name'), null)
  assert.equal(liveUrl({ platform: 'youtube', source, streamId: '12345678901' }), 'https://www.youtube.com/watch?v=12345678901')
  assert.equal(liveUrl({ platform: 'tiktok', source: 'prism.live', streamId: '42' }), 'https://www.tiktok.com/@prism.live/live')
})

test('only converts a recent YouTube live video owned by the configured channel', () => {
  const now = Date.now()
  const video = {
    id: '12345678901',
    snippet: { channelId: source, channelTitle: 'Prism', title: 'Community live', liveBroadcastContent: 'live' },
    liveStreamingDetails: { actualStartTime: new Date(now - 1000).toISOString() },
  }
  assert.equal(parseYouTubeLiveVideo(video, source, now)?.streamId, video.id)
  assert.equal(parseYouTubeLiveVideo(video, 'UC' + 'y'.repeat(22), now), null)
  assert.equal(parseYouTubeLiveVideo({ ...video, liveStreamingDetails: { ...video.liveStreamingDetails, actualEndTime: new Date(now).toISOString() } }, source, now), null)
  assert.equal(parseYouTubeLiveVideo(video, source, now + 3 * 60 * 60_000), null)
  assert.equal(parseYouTubeLiveVideo({ ...video, snippet: { ...video.snippet, liveBroadcastContent: 'upcoming' } }, source, now), null)
})

test('checks relay freshness, signed body, and LIVE event shape', () => {
  const now = Date.now()
  const input = { type: 'live.started', username: 'Prism.Live', liveId: '1245', displayName: 'Prism', title: 'Community live', startedAt: new Date(now).toISOString() }
  const body = Buffer.from(JSON.stringify(input))
  const t = String(Math.floor(now / 1000))
  const signature = 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.').update(body).digest('hex')
  assert.equal(verifyTikTokRelay(signature, body, secret, now), true)
  assert.equal(verifyTikTokRelay(signature, Buffer.from('{}'), secret, now), false)
  assert.equal(verifyTikTokRelay(signature, body, secret, now + 301_000), false)
  assert.equal(parseTikTokRelay(input, now)?.source, 'prism.live')
  assert.equal(parseTikTokRelay({ ...input, type: 'video.published' }, now), null)
  assert.equal(parseTikTokRelay(input, now + 31 * 60_000), null)
})

test('protects external rule reads and returns controlled errors for an unconfigured or unsigned relay', async () => {
  Object.assign(process.env, {
    SUPABASE_DATABASE_URL: 'postgresql://fixture:test@localhost:5432/fixture',
    DISCORD_APPLICATION_ID: guildId,
    DISCORD_CLIENT_SECRET: 'test-fixture',
    DISCORD_REDIRECT_URI: origin + '/api/auth/callback',
    DASHBOARD_SESSION_SECRET: 'a1'.repeat(32),
    DISCORD_BOT_TOKEN: 'fixture-bot',
  })
  delete process.env.TIKTOK_LIVE_RELAY_SECRET
  const request = () => new Request(origin + '/api/webhooks/tiktok', {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
  })
  assert.equal((await GET(new NextRequest(origin + '/api/notifications?guildId=' + guildId + '&platform=youtube'))).status, 401)
  const removeUrl = origin + '/api/notifications?guildId=' + guildId + '&platform=youtube&source=' + source
  assert.equal((await DELETE(new NextRequest(removeUrl, { method: 'DELETE' }))).status, 403)
  assert.equal((await DELETE(new NextRequest(removeUrl, { method: 'DELETE', headers: { Origin: origin } }))).status, 401)
  assert.equal((await POST(request())).status, 503)
  process.env.TIKTOK_LIVE_RELAY_SECRET = secret
  assert.equal((await POST(request())).status, 403)
})
