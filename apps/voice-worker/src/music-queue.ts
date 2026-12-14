import type { PlaybackTrack } from './lavalink.js'
import type { Command } from './commands.js'
import type { Locale } from './music-copy.js'
import { isTtsLanguage } from './tts.js'

// /music requests the website queued in prism.music_commands. The worker claims rows for its own servers,
// runs them and writes the reply back; the website then edits the member's reply.
// origin is 'dashboard' for requests from the website's Music page (migration 20261205000800); older rows have none.
export type QueuedRow = { id: string; guild_id: string; user_id: string; command: string; query: string | null; position: number | null; locale: string; origin?: string }
export type QueuedCommand = Command | { type: 'playlist'; playlistId: string }
export type QueuedRequest = {
  id: string; guildId: string; userId: string; locale: Locale; command: QueuedCommand
  panel?: { requestId: string; channelId: string; messageId: string }
  // Dashboard requests need Manage Server instead of being in the voice channel, and get a queue snapshot back.
  remote?: true
}
export type Reply = { text: string; playing: boolean; notice?: { track: PlaybackTrack; position: number } }

/**
 * A /play reply that started or queued a track: the website draws it as a card (artwork, title, artist, length,
 * queue position) from this JSON, and falls back to `message` for anything it can't read.
 */
export function withCard(reply: Reply): Reply {
  if (!reply.notice) return reply
  const { track, position } = reply.notice
  const card = { title: track.title, artist: track.artist ?? null, durationMs: track.durationMs ?? null, artworkUrl: track.artworkUrl ?? null, position }
  return { ...reply, text: JSON.stringify({ card, message: reply.text }) }
}

// Shorten before encoding. A truncated JSON string makes the entire queue unreadable.
export function dashboardReply(message: string, snapshot: {
  current: { title: string } | null; waiting: string[]; waitingCount: number; paused: boolean; volume: number | null
}) {
  const waiting = [...snapshot.waiting]
  const encode = () => JSON.stringify({ ...snapshot, waiting, message })
  while (encode().length > 2000 && message.length > 80) message = message.slice(0, Math.floor(message.length / 2)) + '…'
  while (encode().length > 2000 && waiting.length) waiting.pop()
  return encode()
}

/**
 * Whether this worker can read its request queue, for the status report. It turns 'failing' after `threshold` polls
 * in a row fail, so one dropped connection doesn't flap the dashboard. Only the error code goes out (28P01 is a wrong
 * password), never the message, which can carry the connection string.
 */
export type QueueHealth = { state: 'ok' | 'failing'; code?: string }
export function createQueueHealth(threshold = 3) {
  let failures = 0
  let code: string | undefined
  return {
    ok() { failures = 0; code = undefined },
    failed(error: unknown) {
      failures++
      const raw = error && typeof error === 'object' ? (error as { code?: unknown }).code : undefined
      code = typeof raw === 'string' && /^[A-Za-z0-9_]{2,32}$/.test(raw) ? raw : undefined
    },
    report(): QueueHealth { return failures >= threshold ? { state: 'failing', ...(code && { code }) } : { state: 'ok' } },
  }
}

export type MusicQueueStore = {
  claim(guildIds: string[]): Promise<QueuedRow[]>
  finish(id: string, reply: Reply): Promise<void>
  playlist(guildId: string, playlistId: string): Promise<string[] | null>
  prune(): Promise<void>
}

const simple = ['queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear'] as const

/** Turns a claimed row into a command. Returns null for anything the website should never have queued. */
export function readQueuedRow(row: QueuedRow): QueuedRequest | null {
  const locale: Locale = row.locale === 'en' ? 'en' : 'th'
  if (row.origin === 'dashboard') {
    // The website never sends panel references for dashboard requests; only play and playlist carry a query.
    let command: QueuedCommand | null = null
    if (row.command === 'playlist' && /^[1-9][0-9]{0,15}$/.test(row.query ?? '')) command = { type: 'playlist', playlistId: row.query! }
    else if (row.command === 'play' && row.query && row.query.trim().length <= 200) command = { type: 'play', query: row.query.trim() }
    else if (row.query) return null
    else if (row.command === 'remove' && Number.isInteger(row.position) && row.position! >= 1 && row.position! <= 20) command = { type: 'remove', position: row.position! }
    else if (row.command === 'volume' && row.position !== null && Number.isInteger(row.position) && row.position >= 0 && row.position <= 100) command = { type: 'volume', value: row.position, exact: true }
    else if (simple.some(type => type === row.command)) command = { type: row.command as typeof simple[number] }
    return command ? { id: row.id, guildId: row.guild_id, userId: row.user_id, locale, command, remote: true } : null
  }
  const scope = row.command === 'play' ? null : /^([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}):([1-9][0-9]{16,19}):([1-9][0-9]{16,19})$/.exec(row.query ?? '')
  const panel = scope?.[1] && scope[2] && scope[3] ? { requestId: scope[1], channelId: scope[2], messageId: scope[3] } : null
  if (row.query && row.command !== 'play' && !row.command.startsWith('tts-') && row.command !== 'focus-start' && row.command !== 'voice-random' && !panel) return null
  let command: Command | null = null
  if (row.command === 'play' && row.query && row.query.trim().length <= 200) command = { type: 'play', query: row.query.trim() }
  else if (row.command === 'remove' && Number.isInteger(row.position) && row.position! >= 1 && row.position! <= 20) command = { type: 'remove', position: row.position! }
  else if (row.command === 'previous' && panel) command = { type: 'previous' }
  else if (row.command === 'loop' && panel) command = { type: 'loop' }
  // /tts join sends "<language>:<text channel>", /tts voice the language alone.
  else if (row.command === 'tts-join') {
    const match = /^([a-zA-Z-]{2,5}):([1-9][0-9]{16,19})$/.exec(row.query ?? '')
    if (match?.[1] && match[2] && isTtsLanguage(match[1])) command = { type: 'tts-join', lang: match[1], textChannelId: match[2] }
  }
  else if (row.command === 'tts-voice' && row.query && isTtsLanguage(row.query)) command = { type: 'tts-voice', lang: row.query }
  else if (row.command === 'tts-leave' && !row.query) command = { type: 'tts-leave' }
  // /focus start sends "<focus minutes>:<break minutes>:<rounds>:<text channel>".
  else if (row.command === 'focus-start') {
    const match = /^([0-9]{1,2}):([0-9]{1,2}):([0-9]):([1-9][0-9]{16,19})$/.exec(row.query ?? '')
    const [focus, rest, rounds] = [Number(match?.[1]), Number(match?.[2]), Number(match?.[3])]
    if (match?.[4] && focus >= 5 && focus <= 90 && rest >= 1 && rest <= 30 && rounds >= 1 && rounds <= 8) command = { type: 'focus-start', focus, rest, rounds, textChannelId: match[4] }
  }
  else if (row.command === 'focus-stop' && !row.query) command = { type: 'focus-stop' }
  // Random voice room panel: any, busy (has people), empty, or leave.
  else if (row.command === 'voice-random' && (row.query === 'any' || row.query === 'busy' || row.query === 'empty' || row.query === 'leave')) command = { type: 'voice-random', mode: row.query }
  else if (row.command === 'volume' && panel && row.position !== null && Number.isInteger(row.position) && row.position >= 0 && row.position <= 100) command = { type: 'volume', value: row.position }
  // /volume percent:<n> sets any level from 0 to 100; the panel buttons only move one step.
  else if (row.command === 'volume' && !row.query && row.position !== null && Number.isInteger(row.position) && row.position >= 0 && row.position <= 100) command = { type: 'volume', value: row.position, exact: true }
  else if (row.command === 'join' && !row.query) command = { type: 'join' }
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
        returning *
      `
    },
    async finish(id, reply) {
      await sql`
        update prism.music_commands set state = 'done', result = ${reply.text.slice(0, 2000)}, playing = ${reply.playing}, finished_at = now()
        where id = ${id} and state = 'running'
      `
    },
    async playlist(guildId, playlistId) {
      const [row] = await sql<{ tracks: unknown }[]>`select tracks from prism.music_playlists where guild_id = ${guildId} and id = ${playlistId}`
      return Array.isArray(row?.tracks) ? row.tracks.filter((track): track is string => typeof track === 'string' && !!track.trim() && track.length <= 200).slice(0, 25) : null
    },
    async prune() {
      await sql`delete from prism.music_commands where created_at < now() - interval '1 day'`
    },
  }
}

/** Polls every intervalMs (default 1.5 s). One poll at a time; a failed poll is logged and retried on the next tick. */
export function startMusicQueue(options: {
  store: MusicQueueStore
  /** Servers to take requests for, read again on every poll so servers that add the bot are picked up. */
  guildIds: () => string[]
  run: (request: QueuedRequest) => Promise<Reply>
  failed: (locale: Locale) => string
  onError: (stage: string, error: unknown) => void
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
        await store.prune().catch(error => onError('prune', error))
      }
      const servers = guildIds()
      const rows = servers.length ? await store.claim(servers) : []
      await Promise.all(rows.map(async row => {
        const request = readQueuedRow(row)
        const reply = request
          ? await run(request).catch(() => ({ text: failed(request.locale), playing: false }))
          : { text: failed(row.locale === 'en' ? 'en' : 'th'), playing: false }
        await store.finish(row.id, reply).catch(error => onError('finish', error))
      }))
    } catch (error) {
      onError('claim', error)
    } finally {
      busy = false
    }
  }

  const timer = setInterval(() => void tick(), intervalMs)
  timer.unref()
  return { tick, stop() { stopped = true; clearInterval(timer) } }
}
