import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { limitsFor, noPremium, readPremium, trialDays, type PremiumStatus } from './plans'

import type { Sql } from 'postgres'
// Until the Premium migration runs, every server reads as free.
const missingTable = (error: unknown) => typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '42P01'

export async function premiumWith(sql: Sql, guildId: string): Promise<PremiumStatus> {
  const rows = await sql<{ status: string; expiresAt: Date }[]>`
    select status, expires_at as "expiresAt" from prism_community.premium where guild_id = ${guildId}
  `.catch(error => { if (missingTable(error)) return []; throw error })
  return rows[0] ? readPremium(rows[0]) : noPremium
}

export const premiumStatus = (config: DashboardConfig, guildId: string) => premiumWith(database(config), guildId)
export const premiumLimits = async (config: DashboardConfig, guildId: string) => limitsFor((await premiumStatus(config, guildId).catch(() => noPremium)).active)

/** Starts the free trial once per server. Returns null when this server already used it. */
export async function startTrial(config: DashboardConfig, guildId: string, guildName: string, userId: string) {
  const sql = database(config)
  await sql`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing`
  const [row] = await sql<{ status: string; expiresAt: Date }[]>`
    insert into prism_community.premium (guild_id, status, expires_at, started_by)
    values (${guildId}, 'trial', now() + ${trialDays}::int * interval '1 day', ${userId})
    on conflict (guild_id) do nothing
    returning status, expires_at as "expiresAt"
  `
  return row ? readPremium(row) : null
}
