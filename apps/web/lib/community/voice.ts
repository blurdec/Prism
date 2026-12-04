import { isSnowflake } from '@/types/discord'
import { isRecord } from './settings'

export type VoiceAttendance = { channelId: string; parentId: string | null; userId: string; roles: string[] }

export function parseVoiceAttendance(value: unknown, now = Date.now()) {
  const latest = Math.floor(now / 60_000) - 1
  if (!isRecord(value) || typeof value.minute !== 'number' || !Number.isSafeInteger(value.minute)
    || value.minute < latest - 2 || value.minute > latest
    || !Array.isArray(value.attendees) || value.attendees.length < 1 || value.attendees.length > 24) return null
  const seen = new Set<string>()
  const attendees: VoiceAttendance[] = []
  for (const member of value.attendees) {
    if (!isRecord(member) || !isSnowflake(member.channelId) || !isSnowflake(member.userId)
      || (member.parentId !== null && !isSnowflake(member.parentId)) || !Array.isArray(member.roles)
      || member.roles.length > 250 || !member.roles.every(isSnowflake) || seen.has(member.userId)) return null
    seen.add(member.userId)
    attendees.push({ channelId: member.channelId, parentId: member.parentId, userId: member.userId, roles: member.roles })
  }
  return { minute: value.minute, attendees }
}
