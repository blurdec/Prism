import type { GuildCommand } from './tools'
import { commandInput } from './tools'
import { isRecord } from './settings'
import { isSnowflake } from '../../types/discord'
import type { MusicRequest } from '../music/commands'

// /spectrum, /goal and /focus. Spectrum and goals read the activity counters; /focus start and stop go to the
// Music Worker through the music queue, because it holds the voice connection and speaks the timer aloud.

export const spectrumCommand: GuildCommand = {
  name: 'spectrum', description: 'Show your activity spectrum and Prism colour',
  options: [{ type: 6, name: 'member', description: 'Someone else in this server', required: false }],
}
export const statsCommand: GuildCommand = {
  name: 'stats', description: 'Messages, voice hours and server ranks for the last 30 days',
  options: [{ type: 6, name: 'member', description: 'Someone else in this server', required: false }],
}
export const goalCommand: GuildCommand = { name: 'goal', description: 'Show this server’s goals and how close everyone is' }
export const focusCommand: GuildCommand = {
  name: 'focus', description: 'Focus timer in your voice channel, announced aloud',
  options: [
    { type: 1, name: 'start', description: 'Start a focus timer in your voice channel', options: [
      { type: 4, name: 'minutes', description: 'Focus minutes per round (25 if not set)', required: false, min_value: 5, max_value: 90 },
      { type: 4, name: 'break', description: 'Break minutes (5 if not set)', required: false, min_value: 1, max_value: 30 },
      { type: 4, name: 'rounds', description: 'Number of rounds (4 if not set)', required: false, min_value: 1, max_value: 8 },
    ] },
    { type: 1, name: 'stop', description: 'Stop the focus timer' },
    { type: 1, name: 'stats', description: 'Your focus time and this week’s top 10' },
  ],
}

/** /spectrum member:<x>: the member to show and the name to print. Falls back to the person who ran it. */
export function spectrumTarget(data: unknown, self: { userId: string; name: string }) {
  const { values } = commandInput(data)
  const id = typeof values.member === 'string' && isSnowflake(values.member) ? values.member : null
  if (!id || id === self.userId) return self
  const resolved = isRecord(data) && isRecord(data.resolved) ? data.resolved : null
  const member = resolved && isRecord(resolved.members) && isRecord(resolved.members[id]) ? resolved.members[id] as Record<string, unknown> : null
  const user = resolved && isRecord(resolved.users) && isRecord(resolved.users[id]) ? resolved.users[id] as Record<string, unknown> : null
  if (user?.bot === true) return null
  const name = [member?.nick, user?.global_name, user?.username].find(value => typeof value === 'string' && value.trim()) as string | undefined
  return { userId: id, name: (name ?? 'member').slice(0, 64) }
}

/** /focus start|stop as a music-queue request: start carries "<focus>:<break>:<rounds>:<text channel>". */
export function parseFocusCommand(data: unknown, channelId: string): MusicRequest | 'stats' | null {
  const { sub, values } = commandInput(data)
  if (sub === 'stats') return 'stats'
  if (sub === 'stop') return { action: 'focus-stop', query: null, position: null }
  if (sub !== 'start' || !isSnowflake(channelId)) return null
  const pick = (value: unknown, fallback: number, min: number, max: number) =>
    value === undefined ? fallback : typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null
  const minutes = pick(values.minutes, 25, 5, 90)
  const rest = pick(values.break, 5, 1, 30)
  const rounds = pick(values.rounds, 4, 1, 8)
  if (minutes === null || rest === null || rounds === null) return null
  return { action: 'focus-start', query: `${minutes}:${rest}:${rounds}:${channelId}`, position: null }
}
