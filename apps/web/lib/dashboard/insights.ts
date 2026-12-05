import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const ticketRanges = [7, 30, 90] as const
export type TicketRange = (typeof ticketRanges)[number]
export const ticketRange = (value: string | null) => value === null ? 30 : ticketRanges.find(days => String(days) === value) ?? null

export type TicketInsights = {
  unassigned: number; claimed: number; medianResolutionSeconds: number | null
  // SLA: median time from opening to the first claim, and open tickets nobody has claimed for over 24 hours.
  medianClaimSeconds: number | null; unclaimedOver24h: number
  ratingAverage: number | null; ratingCount: number
  days: { day: string; opened: number; closed: number }[]
}

type Inviter = { id: string; name: string; uses: number; links: number }
export type InviteInsights = { links: number; uses: number; unknownUses: number; unknownLinks: number; inviters: Inviter[] }

export function buildInviteInsights(invites: unknown[], now = Date.now()): InviteInsights {
  const byInviter = new Map<string, Inviter>()
  let links = 0, uses = 0, unknownUses = 0, unknownLinks = 0

  for (const invite of invites) {
    if (!isRecord(invite) || (invite.type !== undefined && invite.type !== 0)
      || typeof invite.uses !== 'number' || !Number.isInteger(invite.uses) || invite.uses < 0 || invite.uses > 2_147_483_647) continue
    if (typeof invite.max_uses === 'number' && invite.max_uses > 0 && invite.uses >= invite.max_uses) continue
    const expires = typeof invite.expires_at === 'string' ? Date.parse(invite.expires_at)
      : typeof invite.max_age === 'number' && invite.max_age > 0 && typeof invite.created_at === 'string'
        ? Date.parse(invite.created_at) + invite.max_age * 1000 : Infinity
    if (expires <= now) continue

    links++
    uses += invite.uses
    const inviter = invite.inviter
    if (!isRecord(inviter) || !isSnowflake(inviter.id)) {
      unknownUses += invite.uses
      unknownLinks++
      continue
    }

    const existing = byInviter.get(inviter.id)
    if (existing) { existing.uses += invite.uses; existing.links++; continue }
    const name = typeof inviter.username === 'string' && inviter.username.trim() ? inviter.username.slice(0, 80) : inviter.id
    byInviter.set(inviter.id, { id: inviter.id, name, uses: invite.uses, links: 1 })
  }

  const inviters = [...byInviter.values()].sort((a, b) => b.uses - a.uses || b.links - a.links || a.id.localeCompare(b.id))
  return { links, uses, unknownUses, unknownLinks, inviters }
}

export function ticketDailyCsv(days: TicketInsights['days']) {
  return ['date_utc,opened,closed', ...days.map(day => [day.day, day.opened, day.closed].join(','))].join('\r\n') + '\r\n'
}
