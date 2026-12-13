import type { TtsLanguage } from './tts.js'

type BasicCommand = { type: 'help' | 'ping' | 'list' | 'queue' | 'skip' | 'stop' | 'pause' | 'resume' | 'shuffle' | 'clear' | 'join' | 'invalid' }
export type Command = BasicCommand | { type: 'play'; query: string } | { type: 'remove'; position: number } | { type: 'previous' } | { type: 'loop' }
  | { type: 'tts-join'; lang: TtsLanguage; textChannelId: string } | { type: 'tts-leave' } | { type: 'tts-voice'; lang: TtsLanguage }
  | { type: 'focus-start'; focus: number; rest: number; rounds: number; textChannelId: string } | { type: 'focus-stop' }
  | { type: 'voice-random'; mode: 'any' | 'busy' | 'empty' | 'leave' }
  | { type: 'volume'; value: number; exact?: true }

function readLavalinkOrigin(value: string | undefined) {
  try {
    const url = new URL(value ?? '')
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password && url.pathname === '/' && !url.search && !url.hash) {
      return url
    }
  } catch {
    // Report the identical validation error for malformed or unsupported values.
  }
  throw new Error('Set LAVALINK_URL to the HTTP(S) origin of the Lavalink node.')
}

export function readWorkerConfig(env: NodeJS.ProcessEnv) {
  const token = env.DISCORD_BOT_TOKEN?.trim()
  if (!token || /\s/.test(token)) throw new Error('Set DISCORD_BOT_TOKEN in the worker environment.')
  // Empty: play in every server the bot is in. Set: only those servers.
  const listed = new Set(env.PRISM_MUSIC_GUILD_IDS?.split(',').map(id => id.trim()).filter(Boolean))
  if ([...listed].some(id => !/^\d{17,20}$/.test(id))) {
    throw new Error('PRISM_MUSIC_GUILD_IDS must be comma-separated Discord server IDs, or empty for every server.')
  }
  const guildIds = listed.size ? listed : null
  const catalogPath = env.PRISM_MUSIC_CATALOG?.trim()
  const origin = readLavalinkOrigin(env.LAVALINK_URL?.trim())
  const password = env.LAVALINK_PASSWORD
  if (!password || !/^[!-~]{8,128}$/.test(password)) throw new Error('Set LAVALINK_PASSWORD to the Lavalink password (8–128 characters, no spaces).')
  return { token, guildIds, catalogPath, origin, password }
}

/** Members play music with /music, which the website queues in its database, so the worker must read that table. */
export function readMusicQueueUrl(env: NodeJS.ProcessEnv) {
  const value = env.PRISM_MUSIC_DATABASE_URL?.trim()
  try {
    const url = new URL(value ?? '')
    if (['postgres:', 'postgresql:'].includes(url.protocol) && url.hostname && url.password) {
      // Match the web runtime. The queue uses independent, unprepared statements.
      if (url.hostname.endsWith('.pooler.supabase.com') && (!url.port || url.port === '5432')) url.port = '6543'
      return url.toString()
    }
  } catch {
    // Same error for malformed and unsupported values, without echoing the secret.
  }
  throw new Error('Set PRISM_MUSIC_DATABASE_URL to the website\'s postgres:// connection string (with its password), so the music commands work.')
}
