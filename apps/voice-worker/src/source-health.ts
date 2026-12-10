import type { Node } from 'moodenglink'

// Whether the music sites still work through this worker's Lavalink node. YouTube changes often (ciphers,
// SABR-only streams, blocked datacenter addresses), so the dashboard shows this instead of guessing.
// Search is probed every 30 minutes; playback is counted from real plays over the last hour.

export type SearchState = 'ok' | 'failing' | 'unknown'
export type SourceReport = { search: SearchState; plays: number; failures: number }
export type SourcesReport = { youtube: SourceReport; soundcloud: SourceReport }

const probes = { youtube: 'ytsearch:lofi hip hop', soundcloud: 'scsearch:lofi hip hop' } as const
type Source = keyof typeof probes
const windowMs = 60 * 60_000

export function sourceOf(name: unknown): Source | null {
  if (name === 'youtube') return 'youtube'
  if (name === 'soundcloud') return 'soundcloud'
  return null
}

export function createSourceHealth(now: () => number = Date.now) {
  const search: Record<Source, SearchState> = { youtube: 'unknown', soundcloud: 'unknown' }
  const events: Record<Source, { at: number; ok: boolean }[]> = { youtube: [], soundcloud: [] }

  const prune = (source: Source) => {
    const since = now() - windowMs
    events[source] = events[source].filter(event => event.at >= since).slice(-500)
  }

  return {
    /** A track from this source started (ok) or failed to load or play. */
    record(sourceName: unknown, ok: boolean) {
      const source = sourceOf(sourceName)
      if (!source) return
      events[source].push({ at: now(), ok })
      prune(source)
    },
    async probe(node: Node | undefined) {
      if (!node?.connected) return
      await Promise.all((Object.keys(probes) as Source[]).map(async source => {
        const result = await node.rest.loadTracks(probes[source]).catch(() => undefined) as { loadType?: unknown; data?: unknown } | undefined
        search[source] = result?.loadType === 'search' && Array.isArray(result.data) && result.data.length > 0 ? 'ok' : 'failing'
      }))
    },
    report(): SourcesReport {
      const one = (source: Source): SourceReport => {
        prune(source)
        const list = events[source]
        return { search: search[source], plays: list.filter(event => event.ok).length, failures: list.filter(event => !event.ok).length }
      }
      return { youtube: one('youtube'), soundcloud: one('soundcloud') }
    },
  }
}

/** Since 2026-11-16 Discord sends channels the bot can't view as "___hidden___" with flag 1 << 17. */
export function isHiddenFromBot(channel: { name?: string | null; flags?: { bitfield: number } | number | null }) {
  const flags = typeof channel.flags === 'number' ? channel.flags : channel.flags?.bitfield ?? 0
  return channel.name === '___hidden___' || (flags & (1 << 17)) !== 0
}
