import 'server-only'
import { createHash, timingSafeEqual } from 'node:crypto'
import { cache } from 'react'
import { dashboardConfig, type DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'

// pg_cron in the settings database calls community-tick every minute with the secret it keeps in
// prism_status.scheduler (supabase/migrations/20261212000100_prism_database_scheduler.sql).

/** running: called within 3 minutes · stale: called before, or never · missing: no scheduler row · unavailable: read failed. */
export type DatabaseSchedulerState = 'running' | 'stale' | 'missing' | 'unavailable'

const hash = (value: string) => createHash('sha256').update(value).digest()

export const looksLikeDatabaseSecret = (token: string) => /^[0-9a-f]{64}$/.test(token)

/** True when the token is the database scheduler's secret; records the call for the readiness report. */
export async function isDatabaseSchedulerToken(config: DashboardConfig, token: string): Promise<boolean> {
  if (!looksLikeDatabaseSecret(token)) return false
  const sql = database(config)
  const [row] = await sql<{ secret: string }[]>`select secret from prism_status.scheduler where singleton`
    .signal(AbortSignal.timeout(2500))
  if (!row || !timingSafeEqual(hash(row.secret), hash(token))) return false
  await sql`update prism_status.scheduler set last_called_at = statement_timestamp() where singleton`
    .signal(AbortSignal.timeout(2500)).catch(() => console.warn('Could not record the database scheduler call.'))
  return true
}

export const getDatabaseSchedulerState = cache(async (): Promise<DatabaseSchedulerState> => {
  const config = dashboardConfig()
  if (!config) return 'unavailable'
  try {
    const [row] = await database(config)<{ fresh: boolean | null }[]>`
      select last_called_at >= statement_timestamp() - interval '3 minutes' as fresh
      from prism_status.scheduler where singleton
    `.signal(AbortSignal.timeout(2500))
    if (!row) return 'missing'
    return row.fresh ? 'running' : 'stale'
  } catch {
    return 'unavailable'
  }
})
