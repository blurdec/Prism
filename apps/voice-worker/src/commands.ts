import { trackIdPattern } from './catalog.js'

type BasicCommand = { type: 'help' | 'list' | 'queue' | 'skip' | 'stop' | 'invalid' }
export type Command = BasicCommand | { type: 'play'; trackId: string }

export function parseCommand(content: string, prefix: string): Command | null {
  const message = content.trim()
  if (message !== prefix && !message.startsWith(prefix + ' ')) return null

  const [verb, argument, ...rest] = message.slice(prefix.length).trim().split(/\s+/)
  if (rest.length) return { type: 'invalid' }
  if (verb === 'play') return argument && trackIdPattern.test(argument) ? { type: 'play', trackId: argument } : { type: 'invalid' }
  if (argument) return { type: 'invalid' }
  switch (verb) {
    case '':
    case 'help':
      return { type: 'help' }
    case 'list':
    case 'queue':
    case 'skip':
    case 'stop':
      return { type: verb }
    default:
      return { type: 'invalid' }
  }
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
  if (!catalogPath) throw new Error('Set PRISM_MUSIC_CATALOG to the path to the audio catalog JSON.')
  return { token, guildIds, prefix, catalogPath }
}
