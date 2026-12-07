import type { GuildCommand } from '../community/tools'
import { commandInput } from '../community/tools'
import { isSnowflake } from '../../types/discord'

// /music and its queue buttons. Discord sends these to the website; the Music Worker holds the voice connection,
// so the website queues each request in prism.music_commands and the worker writes the reply back.
export const musicActions = ['play', 'queue', 'skip', 'pause', 'resume', 'stop', 'shuffle', 'clear', 'remove', 'join'] as const
export type MusicAction = typeof musicActions[number]
export type MusicRequest = { action: MusicAction | 'previous' | 'volume'; query: string | null; position: number | null }
// 'volume' and 'leave' are subcommands without an action of their own: /volume carries the level, /leave is /stop.
const sub = (name: MusicAction | 'volume' | 'leave', description: string, options: NonNullable<GuildCommand['options']> = []) => ({ type: 1, name, description, options })

export const musicCommand: GuildCommand = {
  name: 'music',
  description: 'Control Prism Music in your voice channel',
  options: [
    sub('play', 'Play a song or add it to the queue', [{ type: 3, name: 'query', description: 'Song and artist, or a YouTube, Spotify, Apple Music or SoundCloud link', required: true, min_length: 1, max_length: 200 }]),
    sub('queue', 'Show what is playing and what is next'),
    sub('skip', 'Skip the current song'),
    sub('pause', 'Pause playback'),
    sub('resume', 'Resume playback'),
    sub('stop', 'Stop playback and clear the queue'),
    sub('shuffle', 'Shuffle the waiting songs (server managers)'),
    sub('clear', 'Clear the waiting songs (server managers)'),
    sub('remove', 'Remove a waiting song', [{ type: 4, name: 'position', description: 'Queue position, 1–20', required: true, min_value: 1, max_value: 20 }]),
    sub('volume', 'Set the playback volume', [{ type: 4, name: 'percent', description: 'Volume, 0–100', required: true, min_value: 0, max_value: 100 }]),
    sub('join', 'Bring Prism into your voice channel'),
    sub('leave', 'Stop the music and make Prism leave'),
  ],
}

const isAction = (value: unknown): value is MusicAction => musicActions.some(action => action === value)

/** Reads a /music interaction's data. Returns null when the subcommand or its option is missing or out of range. */
export function parseMusicCommand(data: unknown): MusicRequest | null {
  const { sub: action, values } = commandInput(data)
  if (action === 'leave') return { action: 'stop', query: null, position: null }
  if (action === 'volume') {
    const percent = values.percent
    return typeof percent === 'number' && Number.isInteger(percent) && percent >= 0 && percent <= 100 ? { action, query: null, position: percent } : null
  }
  if (!isAction(action)) return null
  if (action === 'play') {
    const query = typeof values.query === 'string' ? values.query.trim().replace(/\s+/g, ' ') : ''
    return query && query.length <= 200 ? { action, query, position: null } : null
  }
  if (action === 'remove') {
    const position = values.position
    return typeof position === 'number' && Number.isInteger(position) && position >= 1 && position <= 20 ? { action, query: null, position } : null
  }
  return { action, query: null, position: null }
}

// Queue buttons shown under replies while a song is playing.
export const musicButtonPrefix = 'prism:music:'
const buttonActions = ['pause', 'resume', 'skip', 'stop', 'queue'] as const satisfies readonly MusicAction[]

export function parseMusicButton(customId: string): MusicRequest | null {
  const action = customId.startsWith(musicButtonPrefix) ? customId.slice(musicButtonPrefix.length) : ''
  return buttonActions.some(item => item === action) ? { action: action as MusicAction, query: null, position: null } : null
}

export function parseMusicPanelButton(customId: string, channelId: string, messageId: string): MusicRequest | null {
  if (!isSnowflake(channelId) || !isSnowflake(messageId)) return null
  const match = /^prism:music:(stop|previous|pause|resume|skip|shuffle|volume):([a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12})(?::(0|[1-9][0-9]?|100))?$/.exec(customId)
  if (!match?.[1] || (match[1] === 'volume') !== (match[3] !== undefined)) return null
  return { action: match[1] as MusicRequest['action'], query: `${match[2]}:${channelId}:${messageId}`, position: match[3] === undefined ? null : Number(match[3]) }
}

export function musicButtons(thai: boolean) {
  const label = { pause: ['หยุดชั่วคราว', 'Pause'], resume: ['เล่นต่อ', 'Resume'], skip: ['ข้าม', 'Skip'], stop: ['หยุด', 'Stop'], queue: ['คิว', 'Queue'] } as const
  return [{ type: 1 as const, components: buttonActions.map(action => ({
    type: 2 as const, style: 2 as const, label: label[action][thai ? 0 : 1], custom_id: musicButtonPrefix + action,
  })) }] as [{ type: 1; components: { type: 2; style: 2; label: string; custom_id: string }[] }]
}

export const musicCopy = {
  off: { th: 'เพลงปิดอยู่ในเซิร์ฟเวอร์นี้ ผู้ดูแลเปิดได้ที่แดชบอร์ด → Music', en: 'Music is off in this server. An admin can turn it on in Dashboard → Music.' },
  invalid: { th: 'คำสั่งเพลงไม่ถูกต้อง ลองใหม่อีกครั้ง', en: 'That music command is not valid. Try again.' },
  database: { th: 'Prism ส่งคำสั่งเพลงไม่สำเร็จ ลองใหม่อีกครั้ง', en: 'Prism could not send the music command. Try again shortly.' },
  offline: {
    th: 'Music Worker ไม่ตอบกลับ อาจออฟไลน์อยู่ หรือยังไม่ได้ตั้งให้เล่นในเซิร์ฟเวอร์นี้ (PRISM_MUSIC_GUILD_IDS)',
    en: 'The Music Worker did not respond. It may be offline or not set up for this server (PRISM_MUSIC_GUILD_IDS).',
  },
  slow: { th: 'Music Worker ได้รับคำสั่งแล้วแต่ยังทำไม่เสร็จ ลองดูคิวอีกครั้งในสักครู่', en: 'The Music Worker took the command but has not finished. Check the queue again shortly.' },
} as const

export type MusicRow = { id: string; guildId: string; userId: string; locale: 'th' | 'en' } & MusicRequest

/** Builds the queued row from a verified interaction payload. */
export function musicRow(payload: Record<string, unknown>, request: MusicRequest, userId: string, guildId: string): MusicRow | null {
  if (!isSnowflake(payload.id) || !isSnowflake(userId) || !isSnowflake(guildId)) return null
  const locale = typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale) ? 'en' : 'th'
  return { id: payload.id, guildId, userId, locale, ...request }
}
