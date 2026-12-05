import { searchIdentifier } from './lavalink.js'

type BasicCommand = { type: 'help' | 'ping' | 'list' | 'queue' | 'skip' | 'stop' | 'pause' | 'resume' | 'shuffle' | 'clear' | 'invalid' }
export type Command = BasicCommand | { type: 'play'; query: string } | { type: 'remove'; position: number } | { type: 'previous' } | { type: 'volume'; value: number }

export function parseCommand(content: string, prefix: string): Command | null {
  const message = content.trim()
  if (message !== prefix && !message.startsWith(prefix + ' ')) return null

  const [verb = '', ...arguments_] = message.slice(prefix.length).trim().split(/\s+/)
  if (verb === 'play') {
    const query = arguments_.join(' ')
    return searchIdentifier(query) ? { type: 'play', query } : { type: 'invalid' }
  }
  if (verb === 'remove') {
    const [position = ''] = arguments_
    if (arguments_.length !== 1 || !/^(?:[1-9]|1\d|20)$/.test(position)) return { type: 'invalid' }
    return { type: 'remove', position: Number(position) }
  }
  if (arguments_.length) return { type: 'invalid' }
  switch (verb) {
    case '':
    case 'help':
      return { type: 'help' }
    case 'ping':
      return { type: 'ping' }
    case 'list':
    case 'queue':
    case 'skip':
    case 'stop':
    case 'pause':
    case 'resume':
    case 'shuffle':
    case 'clear':
      return { type: verb }
    default:
      return { type: 'invalid' }
  }
}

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
  const guildIds = new Set(env.PRISM_MUSIC_GUILD_IDS?.split(',').map(id => id.trim()).filter(Boolean))
  if (!guildIds.size || guildIds.size > 25 || [...guildIds].some(id => !/^\d{17,20}$/.test(id))) {
    throw new Error('Set PRISM_MUSIC_GUILD_IDS to between 1 and 25 comma-separated Discord server IDs.')
  }
  const prefix = env.PRISM_MUSIC_PREFIX?.trim() || '!prism'
  if (!/^[!.$?][a-z\d-]{1,15}$/i.test(prefix)) {
    throw new Error('Use a prefix such as !prism, with punctuation followed by 1–15 letters, digits, or hyphens.')
  }
  const catalogPath = env.PRISM_MUSIC_CATALOG?.trim()
  const origin = readLavalinkOrigin(env.LAVALINK_URL?.trim())
  const password = env.LAVALINK_PASSWORD
  if (!password || !/^[!-~]{16,128}$/.test(password)) throw new Error('Set LAVALINK_PASSWORD to a private password of at least 16 characters.')
  return { token, guildIds, prefix, catalogPath, origin, password }
}

/** /music needs the worker to read the website's request table. Unset means /music stays off; !prism still works. */
export function readMusicQueueUrl(env: NodeJS.ProcessEnv) {
  const value = env.PRISM_MUSIC_DATABASE_URL?.trim()
  if (!value) return null
  try {
    const url = new URL(value)
    if (['postgres:', 'postgresql:'].includes(url.protocol) && url.hostname && url.password) return url.toString()
  } catch {
    // Same error for malformed and unsupported values, without echoing the secret.
  }
  throw new Error('Set PRISM_MUSIC_DATABASE_URL to a postgres:// connection string with a password, or leave it unset.')
}
