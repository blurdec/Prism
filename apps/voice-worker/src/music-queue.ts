import type { PlaybackTrack } from './lavalink.js'
import type { Command } from './commands.js'
import type { Locale } from './music-copy.js'

// /music requests the website queued in prism.music_commands. The worker claims rows for its own servers,
// runs them like !prism commands and writes the reply back; the website then edits the member's reply.
export type QueuedRow = { id: string; guild_id: string; user_id: string; command: string; query: string | null; position: number | null; locale: string }
export type QueuedRequest = { id: string; guildId: string; userId: string; locale: Locale; command: Command; panel?: { requestId: string; channelId: string; messageId: string } }
export type Reply = { text: string; playing: boolean; notice?: { track: PlaybackTrack; position: number } }

export type MusicQueueStore = {
  claim(guildIds: string[]): Promise<QueuedRow[]>
  finish(id: string, reply: Reply): Promise<void>
  prune(): Promise<void>
}

const simple = ['queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear'] as const

/** Turns a claimed row into a command. Returns null for anything the website should never have queued. */
export function readQueuedRow(row: QueuedRow): QueuedRequest | null {
  const locale: Locale = row.locale === 'en' ? 'en' : 'th'
  const scope = row.command === 'play' ? null : /^([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}):([1-9][0-9]{16,19}):([1-9][0-9]{16,19})$/.exec(row.query ?? '')
  const panel = scope?.[1] && scope[2] && scope[3] ? { requestId: scope[1], channelId: scope[2], messageId: scope[3] } : null
  if (row.query && row.command !== 'play' && !panel) return null
  let command: Command | null = null
  if (row.command === 'play' && row.query && row.query.trim().length <= 200) command = { type: 'play', query: row.query.trim() }
  else if (row.command === 'remove' && Number.isInteger(row.position) && row.position! >= 1 && row.position! <= 20) command = { type: 'remove', position: row.position! }
  else if (row.command === 'previous' && panel) command = { type: 'previous' }
  else if (row.command === 'volume' && panel && row.position !== null && Number.isInteger(row.position) && row.position >= 0 && row.position <= 100) command = { type: 'volume', value: row.position }
  else if (simple.some(type => type === row.command)) command = { type: row.command as typeof simple[number] }
  return command ? { id: row.id, guildId: row.guild_id, userId: row.user_id, locale, command, ...(panel && { panel }) } : null
}

export function sqlMusicQueueStore(sql: import('postgres').Sql): MusicQueueStore {
  return {
    async claim(guildIds) {
      // skip locked: two worker processes never take the same request. Rows older than 20 s are left to the
      // website, which reports the worker as offline after 15 s.
      return sql<QueuedRow[]>`
        update prism.music_commands set state = 'running'
        where id in (
          select id from prism.music_commands
          where state = 'pending' and guild_id = any(${guildIds}) and created_at > now() - interval '20 seconds'
          order by created_at limit 5 for update skip locked
        )
        returning id, guild_id, user_id, command, query, position, locale
      `
    },
    async finish(id, reply) {
      await sql`
        update prism.music_commands set state = 'done', result = ${reply.text.slice(0, 2000)}, playing = ${reply.playing}, finished_at = now()
        where id = ${id} and state = 'running'
      `
    },
    async prune() {
      await sql`delete from prism.music_commands where created_at < now() - interval '1 day'`
    },
  }
}

/** Polls every intervalMs (default 1.5 s). One poll at a time; a failed poll is logged and retried on the next tick. */
export function startMusicQueue(options: {
  store: MusicQueueStore
  guildIds: string[]
  run: (request: QueuedRequest) => Promise<Reply>
  failed: (locale: Locale) => string
  onError: (stage: string) => void
  intervalMs?: number
  pruneEveryMs?: number
}) {
  const { store, guildIds, run, failed, onError, intervalMs = 1_500, pruneEveryMs = 600_000 } = options
  let stopped = false
  let busy = false
  let lastPrune = 0

  async function tick() {
    if (busy || stopped) return
    busy = true
    try {
      if (Date.now() - lastPrune >= pruneEveryMs) {
        lastPrune = Date.now()
        await store.prune().catch(() => onError('prune'))
      }
      const rows = await store.claim(guildIds)
      await Promise.all(rows.map(async row => {
        const request = readQueuedRow(row)
        const reply = request
          ? await run(request).catch(() => ({ text: failed(request.locale), playing: false }))
          : { text: failed(row.locale === 'en' ? 'en' : 'th'), playing: false }
        await store.finish(row.id, reply).catch(() => onError('finish'))
      }))
    } catch {
      onError('claim')
    } finally {
      busy = false
    }
  }

  const timer = setInterval(() => void tick(), intervalMs)
  timer.unref()
  return { tick, stop() { stopped = true; clearInterval(timer) } }
}
