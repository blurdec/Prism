import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export type InviteSnapshot = Record<string, { uses: number; inviterId: string | null }>
export type TrackedInviteJoin = { memberId: string; inviterId: string | null; joinedAt: string }
export type InviteTrackingReport = {
  enabled: boolean
  workerConfigured: boolean
  joins: TrackedInviteJoin[]
  inviters: { id: string; joins: number }[]
  matched: number
  unknown: number
}

export function parseInviteSnapshot(entries: unknown, keyFor: (code: string) => string): InviteSnapshot | null {
  if (!Array.isArray(entries) || entries.length > 2_000) return null
  const snapshot: InviteSnapshot = {}
  for (const entry of entries) {
    if (!isRecord(entry)) return null
    if (entry.type !== undefined && entry.type !== 0) continue
    if (typeof entry.code !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(entry.code)
      || typeof entry.uses !== 'number' || !Number.isSafeInteger(entry.uses) || entry.uses < 0) return null
    const inviterId = isRecord(entry.inviter) && isSnowflake(entry.inviter.id) ? entry.inviter.id : null
    snapshot[keyFor(entry.code)] = { uses: entry.uses, inviterId }
  }
  return snapshot
}

/** Match a single increase on a known invite. New or removed links can hide another increase. */
export function matchInviteJoin(previous: InviteSnapshot | null, current: InviteSnapshot | null): string | null {
  if (!previous || !current || Object.keys(previous).length !== Object.keys(current).length) return null
  let inviter: string | null = null
  let delta = 0
  for (const [key, next] of Object.entries(current)) {
    if (!Object.hasOwn(previous, key)) return null
    const before = previous[key]
    if (!before || before.inviterId !== next.inviterId || before.uses > next.uses) return null
    const gained = next.uses - before.uses
    if (gained) { delta += gained; inviter = next.inviterId }
    if (delta > 1) return null
  }
  return delta === 1 ? inviter : null
}

export function parseInviteTrackingSetting(value: unknown): boolean | null {
  return isRecord(value) && Object.keys(value).length === 1 && typeof value.enabled === 'boolean' ? value.enabled : null
}
