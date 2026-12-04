import { isSnowflake } from '../../types/discord'
import { isRecord, toolLimits } from './settings'

// Request bodies for Wave 3 dashboard actions (not settings, which use parseCommunityChange).

const keys = (value: Record<string, unknown>, expected: string[]) => Object.keys(value).sort().join() === [...expected].sort().join()
const requestId = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9-]{36}$/.test(value)
const cleanText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= max
  && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(value) ? value.trim() : null

export function parseAdjustment(value: unknown) {
  if (!isRecord(value) || !keys(value, ['amount', 'reason', 'requestId', 'userId'])) return null
  const { userId, amount } = value
  const reason = cleanText(value.reason, toolLimits.reason)
  if (!isSnowflake(userId) || typeof amount !== 'number' || !Number.isInteger(amount) || amount === 0
    || amount < toolLimits.adjust[0] || amount > toolLimits.adjust[1] || !reason || !requestId(value.requestId)) return null
  return { userId, amount, reason, requestId: value.requestId }
}

export function parseFacetAction(value: unknown) {
  if (!isRecord(value) || !keys(value, ['action', 'facetId', 'userId'])) return null
  if ((value.action !== 'award' && value.action !== 'revoke') || typeof value.facetId !== 'string' || !/^[a-z0-9]{8}$/.test(value.facetId)
    || !isSnowflake(value.userId)) return null
  return { action: value.action, facetId: value.facetId, userId: value.userId }
}

export type ScheduleAction =
  | { action: 'create'; requestId: string; channelId: string; content: string; runAt: Date; repeatHours: 0 | 24 | 168 }
  | { action: 'cancel'; id: string }

export function parseScheduleAction(value: unknown, now = Date.now()): ScheduleAction | null {
  if (!isRecord(value)) return null
  if (value.action === 'cancel') {
    return keys(value, ['action', 'id']) && typeof value.id === 'string' && /^[1-9][0-9]{0,15}$/.test(value.id) ? { action: 'cancel', id: value.id } : null
  }
  if (value.action !== 'create' || !keys(value, ['action', 'channelId', 'content', 'repeatHours', 'requestId', 'runAt'])) return null
  const content = typeof value.content === 'string' && value.content.trim() && value.content.trim().length <= toolLimits.scheduledContent
    && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(value.content) ? value.content.trim() : null
  const runAt = typeof value.runAt === 'string' && value.runAt.length <= 40 ? new Date(value.runAt) : null
  if (!requestId(value.requestId) || !isSnowflake(value.channelId) || !content || !runAt || Number.isNaN(runAt.getTime())
    || runAt.getTime() < now + 60_000 || runAt.getTime() > now + 365 * 86_400_000
    || (value.repeatHours !== 0 && value.repeatHours !== 24 && value.repeatHours !== 168)) return null
  return { action: 'create', requestId: value.requestId, channelId: value.channelId, content, runAt, repeatHours: value.repeatHours }
}

export const slowmodeValues = [0, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 21600] as const

export function parseSlowmode(value: unknown) {
  if (!isRecord(value) || !keys(value, ['channelId', 'seconds']) || !isSnowflake(value.channelId)
    || typeof value.seconds !== 'number' || !Number.isInteger(value.seconds) || value.seconds < 0 || value.seconds > 21_600) return null
  return { channelId: value.channelId, seconds: value.seconds }
}
