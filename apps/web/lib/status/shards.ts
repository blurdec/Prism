import type { Probe } from './types'
export type Shard = {
  id: number
  connected: boolean
  latencyMs: number | null
  servers: number
}

/** Reported only by the Music Worker: whether its Lavalink node is connected and verified, and whether
 * each music site still searches and plays through it (plays and failures over the last hour). */
export type SourceReport = { search: 'ok' | 'failing' | 'unknown'; plays: number; failures: number }
export type MusicSources = { youtube: SourceReport; soundcloud: SourceReport }
export type TtsReport = { voice: 'cloud' | 'translate'; cloud: number; fallback: number }
/** Whether the Music Worker can read its request queue in the database; `code` is the error code only (28P01: wrong password). */
export type QueueReport = { state: 'ok' | 'failing'; code?: string }
export type MusicReport = { lavalink: 'ready' | 'connecting'; sources?: MusicSources; tts?: TtsReport; queue?: QueueReport }

function parseSource(value: unknown): SourceReport | null {
  if (!value || typeof value !== 'object') return null
  const { search, plays, failures } = value as Record<string, unknown>
  if ((search !== 'ok' && search !== 'failing' && search !== 'unknown') || !integer(plays, 0, 1_000_000) || !integer(failures, 0, 1_000_000)) return null
  return { search, plays, failures }
}

/**
 * Lavalink runs next to the Music Worker, usually where the website cannot reach it. When the website has no
 * LAVALINK_URL of its own, the status shows what the worker last reported instead of "unconfigured".
 */
export function lavalinkFromWorker(direct: Probe, report: ShardReport): Probe {
  if (direct.state !== 'unconfigured') return { ...direct, source: 'direct' as const }
  if ((report.mode !== 'live' && report.mode !== 'stale') || !report.music) return direct
  const sources = report.music.sources && { youtube: report.music.sources.youtube.search, soundcloud: report.music.sources.soundcloud.search }
  const base = { latencyMs: null, source: 'worker' as const, ...(sources && { sources }) }
  if (report.mode === 'stale') return { ...base, state: 'down' as const, reason: 'worker-offline' as const }
  if (report.music.lavalink !== 'ready') return { ...base, state: 'down' as const, reason: 'worker-connecting' as const }
  // Online with Lavalink, but no music request reaches it: every /play, /tts and dashboard control goes unanswered.
  if (report.music.queue?.state === 'failing') return { ...base, state: 'down' as const, reason: 'worker-queue' as const }
  // Ready, but a music site that stopped searching makes playback partly broken.
  return { ...base, state: sources && (sources.youtube === 'failing' || sources.soundcloud === 'failing') ? 'degraded' as const : 'up' as const }
}

/** The public status page's copy: the member total and the music queue's error code are for the owner's dashboard only. */
export function publicShardReport(report: ShardReport): ShardReport {
  const shards = { ...report }
  if ('reach' in shards) delete shards.reach
  if ('music' in shards && shards.music?.queue) shards.music = { ...shards.music, queue: { state: shards.music.queue.state } }
  return shards
}

export type ShardReport =
  | { mode: 'unconfigured' | 'waiting' | 'unavailable' }
  | { mode: 'live' | 'stale'; checkedAt: string; shardCount: number; shards: Shard[]; music?: MusicReport; reach?: number }

const maxShards = 1024

function integer(value: unknown, min: number, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max
}

export function parseShardSnapshot(value: unknown) {
  if (!value || typeof value !== 'object' || !('shardCount' in value) || !('shards' in value)) return null
  const { shardCount, shards } = value
  if (!integer(shardCount, 1, maxShards) || !Array.isArray(shards) || !shards.length || shards.length > shardCount) return null

  const ids = new Set<number>()
  const rows: Shard[] = []
  for (const shard of shards) {
    if (!shard || typeof shard !== 'object') return null
    const { id, connected, latencyMs, servers } = shard
    if (!integer(id, 0, shardCount - 1) || ids.has(id) || typeof connected !== 'boolean'
      || (latencyMs !== null && (!connected || !integer(latencyMs, 0, 60_000))) || !integer(servers, 0, 10_000_000)) return null
    ids.add(id)
    rows.push({ id, connected, latencyMs, servers })
  }
  const reach = 'reach' in value && integer(value.reach, 0, 100_000_000_000) ? value.reach : undefined
  const result = { shardCount, shards: rows.sort((a, b) => a.id - b.id), ...(reach !== undefined && { reach }) }
  if (!('music' in value) || value.music === undefined) return result
  const music = value.music
  if (!music || typeof music !== 'object' || !('lavalink' in music) || (music.lavalink !== 'ready' && music.lavalink !== 'connecting')) return null
  // Older workers send no sources; a malformed sources object is dropped rather than rejecting the whole report.
  const raw = 'sources' in music && music.sources && typeof music.sources === 'object' ? music.sources as Record<string, unknown> : null
  const youtube = raw && parseSource(raw.youtube)
  const soundcloud = raw && parseSource(raw.soundcloud)
  const rawTts = 'tts' in music && music.tts && typeof music.tts === 'object' ? music.tts as Record<string, unknown> : null
  const tts = rawTts && (rawTts.voice === 'cloud' || rawTts.voice === 'translate') && integer(rawTts.cloud, 0, 1_000_000) && integer(rawTts.fallback, 0, 1_000_000)
    ? { voice: rawTts.voice, cloud: rawTts.cloud, fallback: rawTts.fallback } satisfies TtsReport : null
  const rawQueue = 'queue' in music && music.queue && typeof music.queue === 'object' ? music.queue as Record<string, unknown> : null
  const queue = rawQueue && (rawQueue.state === 'ok' || rawQueue.state === 'failing')
    ? { state: rawQueue.state, ...(typeof rawQueue.code === 'string' && /^[A-Za-z0-9_]{2,32}$/.test(rawQueue.code) && { code: rawQueue.code }) } satisfies QueueReport : null
  return { ...result, music: { lavalink: music.lavalink, ...(youtube && soundcloud && { sources: { youtube, soundcloud } }), ...(tts && { tts }), ...(queue && { queue }) } satisfies MusicReport }
}

export function shardForServer(value: string, shardCount: number) {
  const id = value.trim()
  if (!/^[1-9]\d{16,19}$/.test(id) || !integer(shardCount, 1, maxShards)) return null
  const snowflake = BigInt(id)
  if (snowflake > (1n << 64n) - 1n) return null
  return Number((snowflake >> 22n) % BigInt(shardCount))
}
