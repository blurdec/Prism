import { createHmac, timingSafeEqual } from 'node:crypto'
import { sourceId, type ExternalLiveEvent } from './platforms'
import { isRecord } from './template'

export function verifyTikTokRelay(signature: string | null, body: Uint8Array, secret: string, now = Date.now()) {
  const match = signature?.match(/^t=(\d{10}),v1=([a-f\d]{64})$/)
  if (!match?.[1] || !match[2] || Math.abs(now - Number(match[1]) * 1000) > 5 * 60_000) return false
  const expected = createHmac('sha256', secret).update(match[1] + '.').update(body).digest()
  return timingSafeEqual(expected, Buffer.from(match[2], 'hex'))
}

export function parseTikTokRelay(value: unknown, now = Date.now()): ExternalLiveEvent | null {
  if (!isRecord(value) || value.type !== 'live.started' || Object.keys(value).length !== 6) return null
  const source = sourceId('tiktok', value.username)
  const { liveId, displayName, title, startedAt } = value
  const timestamp = typeof startedAt === 'string' ? Date.parse(startedAt) : NaN
  if (!source || typeof liveId !== 'string' || !/^\d{1,30}$/.test(liveId)
    || typeof displayName !== 'string' || displayName.length < 1 || displayName.length > 100
    || typeof title !== 'string' || title.length > 256 || !Number.isFinite(timestamp)
    || timestamp > now + 60_000 || timestamp < now - 30 * 60_000) return null
  return { platform: 'tiktok', source, streamId: liveId, streamer: displayName, title }
}
