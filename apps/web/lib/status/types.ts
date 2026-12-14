import type { ShardReport } from './shards'

export const serviceIds = ['web', 'interactions', 'supabase-db', 'supabase-auth', 'lavalink'] as const
export type ServiceId = (typeof serviceIds)[number]
export type ProbeState = 'up' | 'degraded' | 'down' | 'unconfigured'
export type HistoryState = Exclude<ProbeState, 'unconfigured'> | 'unknown'

export type Probe = {
  state: ProbeState
  latencyMs: number | null
  reason?: 'timeout' | 'request' | 'response' | 'discord-config' | 'slow' | 'worker-connecting' | 'worker-offline' | 'worker-queue'
  /** 'worker': the website cannot reach the node itself, so this is what the Music Worker last reported. */
  source?: 'direct' | 'worker'
  /** Music sites as the Music Worker last searched them (Lavalink only). */
  sources?: { youtube: 'ok' | 'failing' | 'unknown'; soundcloud: 'ok' | 'failing' | 'unknown' }
}

export type StatusSample = {
  checkedAt: string
  services: Record<ServiceId, Probe>
}

export type HistoryDay = { date: string; services: Record<ServiceId, HistoryState> }
export type StatusHistory = { mode: 'monitored' | 'demo' | 'unavailable' | 'unconfigured'; days: HistoryDay[] }
export type StatusReport = { sample: StatusSample; history: StatusHistory; shards: ShardReport }
