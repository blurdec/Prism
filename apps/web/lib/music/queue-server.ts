import 'server-only'
import { setTimeout as sleep } from 'node:timers/promises'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database, readMusicEnabled } from '@/lib/dashboard/database'
import { musicButtons, musicCopy, musicRow, type MusicRequest, type MusicRow } from './commands'
import { musicCardEmbed, readMusicCard } from './card'
import { bumpActivity } from '@/lib/community/activity-server'
import type { MessageEmbed } from '../../types/discord'

// A cold connection from a fresh function can fail its first query; the second try reuses the reconnected pool.
async function retryOnce<T>(label: string, run: () => Promise<T>): Promise<T | null> {
  try { return await run() } catch (first) {
    try { return await run() } catch (error) {
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code).slice(0, 60) : 'UNKNOWN'
      const firstCode = first && typeof first === 'object' && 'code' in first ? String(first.code).slice(0, 60) : 'UNKNOWN'
      console.error('[prism] Music %s failed twice (%s, %s)', label, firstCode, code)
      return null
    }
  }
}

type Outcome = { state: string; result: string | null; playing: boolean }
export type MusicStore = {
  insert(row: MusicRow): Promise<boolean>
  read(id: string): Promise<Outcome | null>
  expire(id: string): Promise<boolean>
  /** Counts a song request toward Spectrum and server goals. */
  counted?(row: MusicRow): Promise<void>
}

export function musicStore(config: DashboardConfig): MusicStore {
  const sql = () => database(config)
  return {
    async insert(row) {
      const rows = await sql()`
        insert into prism.music_commands (id, guild_id, user_id, command, query, position, locale)
        values (${row.id}, ${row.guildId}, ${row.userId}, ${row.action}, ${row.query}, ${row.position}, ${row.locale})
        on conflict (id) do nothing returning id
      `.signal(AbortSignal.timeout(5_000))
      return rows.length > 0
    },
    async read(id) {
      const [row] = await sql()<Outcome[]>`
        select state, result, playing from prism.music_commands where id = ${id}
      `.signal(AbortSignal.timeout(2_000))
      return row ?? null
    },
    async counted(row) {
      await bumpActivity(config, row.guildId, 'music', [row.userId])
    },
    async expire(id) {
      const rows = await sql()`
        update prism.music_commands set state = 'expired', finished_at = now() where id = ${id} and state = 'pending' returning id
      `.signal(AbortSignal.timeout(2_000))
      return rows.length > 0
    },
  }
}

/**
 * Queues one music request and waits for the Music Worker's reply. The worker polls every ~1.5 s and only takes
 * rows younger than 20 s, so a request nobody claims within 15 s is marked expired and reported as offline.
 * The interaction id is the row id, so a retried delivery never queues the same request twice.
 */
type Wait = { timeoutMs: number; stepMs: number; sleep: (ms: number) => Promise<unknown> }
export async function runMusicRequest(store: MusicStore, row: MusicRow, wait: Wait = { timeoutMs: 15_000, stepMs: 500, sleep: ms => sleep(ms) }) {
  const copy = (key: keyof typeof musicCopy) => musicCopy[key][row.locale]
  const inserted = await retryOnce('insert', () => store.insert(row))
  if (inserted === null) return { content: copy('database') }
  if (inserted && row.action === 'play') await store.counted?.(row).catch(() => {})
  const deadline = Date.now() + wait.timeoutMs
  let claimed = false
  while (Date.now() < deadline) {
    await wait.sleep(wait.stepMs)
    const outcome = await store.read(row.id).catch(() => null)
    if (outcome?.state === 'done' && outcome.result) {
      const components = outcome.playing && (!row.query || row.action === 'play') ? musicButtons(row.locale === 'th') : undefined
      const drawn = readMusicCard(outcome.result)
      if (drawn) return { content: '', embeds: [musicCardEmbed(drawn.card, row.locale, row.userId)] as MessageEmbed[], components }
      return { content: outcome.result, components }
    }
    if (outcome?.state === 'running') claimed = true
  }
  if (!claimed && await store.expire(row.id).catch(() => false)) return { content: copy('offline') }
  return { content: copy('slow') }
}

/** /music and the queue buttons: checks Settings → Music, then hands the request to the Music Worker. */
export async function handleMusic(config: DashboardConfig, payload: Record<string, unknown>, guildId: string, userId: string,
  request: MusicRequest | null, store: MusicStore = musicStore(config), enabled = () => readMusicEnabled(config, guildId)) {
  const thai = !(typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale))
  const copy = (key: keyof typeof musicCopy) => musicCopy[key][thai ? 'th' : 'en']
  const on = await retryOnce('settings read', enabled)
  if (on === null) return { content: copy('database') }
  if (!on) return { content: copy('off') }
  const row = request ? musicRow(payload, request, userId, guildId) : null
  if (!row) return { content: copy('invalid') }
  return runMusicRequest(store, row)
}
