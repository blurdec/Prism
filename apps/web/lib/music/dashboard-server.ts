import 'server-only'
import { randomInt } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { dashboardRequestId, parseMusicSnapshot, playlistLimits, type DashboardMusicRequest, type MusicSnapshot, type Playlist } from './dashboard'

const timeout = () => AbortSignal.timeout(3_000)
const missing = (error: unknown) => typeof error === 'object' && error !== null && ['42703', '42P01', '23514'].includes(String((error as { code?: unknown }).code))

export type DashboardMusicResult =
  | { state: 'done'; snapshot: MusicSnapshot }
  | { state: 'offline' | 'slow' | 'unavailable' | 'failed' }

/**
 * Queues one dashboard request and waits up to 15 s for the Music Worker, like /music. A request nobody claims is
 * marked expired so the worker never runs it late. 'unavailable' means migration 20261205000800 is not applied.
 */
export async function runDashboardMusic(config: DashboardConfig, guildId: string, userId: string, locale: 'th' | 'en',
  request: DashboardMusicRequest, wait = { timeoutMs: 15_000, stepMs: 500 }): Promise<DashboardMusicResult> {
  const sql = database(config)
  const id = dashboardRequestId(() => randomInt(0, 1_000_000) / 1_000_000)
  const inserted = await sql`
    insert into prism.music_commands (id, guild_id, user_id, command, query, position, locale, origin)
    values (${id}, ${guildId}, ${userId}, ${request.action}, ${request.query}, ${request.position}, ${locale}, 'dashboard')
  `.signal(timeout()).then(() => true, error => missing(error) ? 'unavailable' as const : false)
  if (inserted === 'unavailable') return { state: 'unavailable' }
  if (!inserted) return { state: 'failed' }
  const deadline = Date.now() + wait.timeoutMs
  let claimed = false
  while (Date.now() < deadline) {
    await sleep(wait.stepMs)
    const [row] = await sql<{ state: string; result: string | null }[]>`select state, result from prism.music_commands where id = ${id}`
      .signal(timeout()).catch(() => [])
    if (row?.state === 'done') {
      const snapshot = parseMusicSnapshot(row.result)
      return snapshot ? { state: 'done', snapshot } : { state: 'failed' }
    }
    if (row?.state === 'running') claimed = true
  }
  if (!claimed) {
    const expired = await sql`update prism.music_commands set state = 'expired', finished_at = now() where id = ${id} and state = 'pending' returning id`
      .signal(timeout()).catch(() => [])
    if (expired.length) return { state: 'offline' }
  }
  return { state: 'slow' }
}

export async function listPlaylists(config: DashboardConfig, guildId: string): Promise<Playlist[] | null> {
  return database(config)<Playlist[]>`
    select id::text, name, tracks, updated_at::text as "updatedAt" from prism.music_playlists where guild_id = ${guildId} order by name
  `.signal(timeout()).catch(error => { if (missing(error)) return null; throw error })
}

export async function savePlaylist(config: DashboardConfig, guildId: string, guildName: string, userId: string, id: string | null, name: string, tracks: string[]) {
  const sql = database(config)
  return sql.begin(async tx => {
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing`
    if (id) {
      const [row] = await tx<{ id: string }[]>`update prism.music_playlists set name = ${name}, tracks = ${tx.json(tracks)}::jsonb, updated_at = now()
        where guild_id = ${guildId} and id = ${id} returning id::text`
      return row ? 'saved' as const : 'missing' as const
    }
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:playlists:' || ${guildId}, 0))`
    const [count] = await tx<{ count: number }[]>`select count(*)::int from prism.music_playlists where guild_id = ${guildId}`
    if ((count?.count ?? 0) >= playlistLimits.playlists) return 'limit' as const
    await tx`insert into prism.music_playlists (guild_id, name, tracks, created_by) values (${guildId}, ${name}, ${tx.json(tracks)}::jsonb, ${userId})`
    return 'saved' as const
  }).catch(error => {
    if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '23505') return 'duplicate' as const
    if (missing(error)) return 'unavailable' as const
    throw error
  })
}

export async function deletePlaylist(config: DashboardConfig, guildId: string, id: string) {
  await database(config)`delete from prism.music_playlists where guild_id = ${guildId} and id = ${id}`.signal(timeout())
}
