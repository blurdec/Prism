import 'server-only'
import { cache } from 'react'
import { dashboardConfig, type DashboardConfig } from './config'
import { database } from './database'
import { memberRelayConfigured } from './integration-status'

export type MemberWorkerState = 'unconfigured' | 'waiting' | 'online' | 'disconnected' | 'stale' | 'unavailable'

export async function recordWorkerHealth(config: DashboardConfig, connected: boolean) {
  await database(config)`
    insert into prism_status.member_worker_health (singleton, connected, received_at)
    values (true, ${connected}, statement_timestamp())
    on conflict (singleton) do update set connected = excluded.connected, received_at = excluded.received_at
    where prism_status.member_worker_health.received_at < excluded.received_at
  `.signal(AbortSignal.timeout(2500))
}

export const getMemberWorkerState = cache(async (): Promise<MemberWorkerState> => {
  if (!memberRelayConfigured()) return 'unconfigured'
  const config = dashboardConfig()
  if (!config) return 'unavailable'
  try {
    const [row] = await database(config)<{ connected: boolean; stale: boolean }[]>`
      select connected, received_at < statement_timestamp() - interval '3 minutes' as stale
      from prism_status.member_worker_health where singleton
    `.signal(AbortSignal.timeout(2500))
    if (!row) return 'waiting'
    if (row.stale) return 'stale'
    return row.connected ? 'online' : 'disconnected'
  } catch {
    return 'unavailable'
  }
})
