import { Events, Status, type Client } from 'discord.js'
import { log } from './log.js'
import type { SourcesReport } from './source-health.js'
import type { QueueHealth } from './music-queue.js'

/** Which TTS voice the worker uses, and how many lines this hour came from Cloud TTS or fell back to Translate. */
export type TtsReport = { voice: 'cloud' | 'translate'; cloud: number; fallback: number }
export type MusicState = { lavalink: 'ready' | 'connecting'; sources?: SourcesReport; tts?: TtsReport; queue?: QueueHealth }

/** `music` reports whether this worker's Lavalink node is verified, so the dashboard can show Music readiness. */
export function startShardReporter(client: Client, music?: () => MusicState) {
  const origin = process.env.PRISM_SHARD_STATUS_ORIGIN
  const token = process.env.PRISM_SHARD_STATUS_TOKEN
  if (!origin && !token) return () => {}

  let endpoint: URL
  try {
    const base = new URL(origin ?? '')
    if (base.protocol !== 'https:' || base.username || base.password || base.pathname !== '/' || base.search || base.hash
      || !token || !/^[a-f0-9]{64}$/i.test(token)) throw new Error('Invalid shard reporter configuration')
    endpoint = new URL('/api/status/shards', base)
  } catch {
    log.warn('Prism shard reporting is disabled. Check the status origin and token.')
    return () => {}
  }

  const controller = new AbortController()
  let pending = false
  let failed = false

  async function publish() {
    if (pending || !client.ws.shards.size) return
    const guildCounts = new Map<number, number>()
    // Members across every server (a person in two servers counts twice): Discord reviews privileged
    // intents once an app reaches 10,000 users, so the dashboard warns as Prism gets close.
    let reach = 0
    for (const guild of client.guilds.cache.values()) {
      if (!guild.available) continue
      guildCounts.set(guild.shardId, (guildCounts.get(guild.shardId) ?? 0) + 1)
      if (Number.isSafeInteger(guild.memberCount) && guild.memberCount > 0) reach += guild.memberCount
    }
    const shards = client.ws.shards.map(shard => {
      const connected = shard.status === Status.Ready
      return {
        id: shard.id,
        connected,
        latencyMs: connected && Number.isFinite(shard.ping) && shard.ping >= 0 && shard.ping <= 60_000 ? Math.round(shard.ping) : null,
        servers: guildCounts.get(shard.id) ?? 0,
      }
    })
    const shardCount = client.options.shardCount ?? shards.length
    pending = true
    try {
      const response = await fetch(endpoint, {
        method: 'POST', redirect: 'error',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ shardCount, shards, reach, ...(music && { music: music() }) }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5_000)]),
      })
      if (!response.ok) throw new Error('Shard snapshot rejected')
      failed = false
    } catch {
      if (!failed && !controller.signal.aborted) log.warn('Prism could not publish its Gateway shard health.')
      failed = true
    } finally {
      pending = false
    }
  }

  client.once(Events.ClientReady, publish)
  const timer = setInterval(() => void publish(), 30_000)
  timer.unref()
  return () => {
    client.off(Events.ClientReady, publish)
    clearInterval(timer)
    controller.abort()
  }
}
