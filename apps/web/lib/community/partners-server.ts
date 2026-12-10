import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { audit } from './database'
import { partnerWeekStart, type PartnerCounts } from './partners'

// Partnerships are audit log rows (event partner.added), so counting needs no table of its own.

export async function recordPartner(config: DashboardConfig, guildId: string, guildName: string, staffId: string, partner: string, contactId: string | null): Promise<PartnerCounts> {
  await audit(config, guildId, guildName, staffId, 'partner.added', { partner, ...(contactId && { targetId: contactId }) })
  return partnerCounts(config, guildId, staffId)
}

export async function partnerCounts(config: DashboardConfig, guildId: string, staffId: string): Promise<PartnerCounts> {
  const sql = database(config)
  const [row] = await sql<{ week: number; total: number }[]>`
    select count(*) filter (where created_at >= ${partnerWeekStart(new Date())})::int as week, count(*)::int as total
    from prism.audit_logs where guild_id = ${guildId} and event_type = 'partner.added' and actor_id = ${staffId}
  `
  return { week: row?.week ?? 0, total: row?.total ?? 0 }
}

export type PartnerBoardRow = { staffId: string; week: number; total: number }

/** Every staff member who logged a partner, most this week first. */
export async function partnerBoard(config: DashboardConfig, guildId: string): Promise<PartnerBoardRow[]> {
  const sql = database(config)
  return sql<PartnerBoardRow[]>`
    select actor_id as "staffId", count(*) filter (where created_at >= ${partnerWeekStart(new Date())})::int as week, count(*)::int as total
    from prism.audit_logs where guild_id = ${guildId} and event_type = 'partner.added' and actor_id is not null
    group by actor_id order by week desc, total desc limit 25
  `
}
