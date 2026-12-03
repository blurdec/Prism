import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export type StickyChange = { channelId: string; content: null } | { channelId: string; content: string; cooldownSeconds: number }

export function parseStickyChange(value: unknown): StickyChange | null {
  if (!isRecord(value) || !isSnowflake(value.channelId) || !/^[1-9][0-9]{16,19}$/.test(value.channelId)) return null
  const { channelId, content, cooldownSeconds } = value
  if (content === null) return { channelId, content }
  if (typeof content !== 'string' || !content.trim() || content.length > 2000
    || typeof cooldownSeconds !== 'number' || !Number.isInteger(cooldownSeconds) || cooldownSeconds < 60 || cooldownSeconds > 3600) return null
  return { channelId, content: content.trim(), cooldownSeconds }
}

export function stickyPayload(content: string, sourceId: string) {
  return { content, allowed_mentions: { parse: [] }, nonce: sourceId, enforce_nonce: true }
}
