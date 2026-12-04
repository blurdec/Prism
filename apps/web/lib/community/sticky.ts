import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export type StickyChange = { channelId: string; content: null } | { channelId: string; content: string; cooldownSeconds: number; expiresAt?: string | null }

export function parseStickyChange(value: unknown, now = Date.now()): StickyChange | null {
  if (!isRecord(value) || !isSnowflake(value.channelId) || !/^[1-9][0-9]{16,19}$/.test(value.channelId)) return null
  const { channelId, content, cooldownSeconds, expiresAt } = value
  if (content === null) return { channelId, content }
  if (typeof content !== 'string' || !content.trim() || content.length > 2000
    || typeof cooldownSeconds !== 'number' || !Number.isInteger(cooldownSeconds) || cooldownSeconds < 60 || cooldownSeconds > 3600) return null
  if (expiresAt !== undefined && expiresAt !== null) {
    if (typeof expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(expiresAt)) return null
    const time = Date.parse(expiresAt)
    if (!Number.isFinite(time) || new Date(time).toISOString() !== expiresAt || time <= now || time > now + 365 * 86_400_000) return null
  }
  return { channelId, content: content.trim(), cooldownSeconds, ...(expiresAt !== undefined && { expiresAt }) }
}

export function stickyPayload(content: string, sourceId: string) {
  return { content, allowed_mentions: { parse: [] }, nonce: sourceId, enforce_nonce: true }
}
