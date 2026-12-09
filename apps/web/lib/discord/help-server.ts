import 'server-only'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { isSnowflake } from '@/types/discord'
import type { Locale } from '@/lib/i18n'
import { fallbackCommands, helpMessage, readRegisteredCommands, type RegisteredCommand } from './help'
import { globalCommands, globalCommandsMatch } from './global-commands'

const cache = new Map<string, { at: number; commands: RegisteredCommand[] }>()
const FRESH_MS = 60_000
let lastGlobalRepair = 0

async function list(bot: DiscordBotConfig, path: string): Promise<unknown[] | null> {
  const response = await discordFetch(bot, path, { signal: AbortSignal.timeout(2500) }).catch(() => null)
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return null }
  const json: unknown = await response.json().catch(() => null)
  return Array.isArray(json) ? json : null
}

// The global commands (/help, /ping, /status) are set by scripts/register-global-commands.mjs. If Discord still has an
// older set (an earlier bot name in the descriptions, a leftover command), put Prism's back, at most every 10 minutes.
async function repairGlobalCommands(bot: DiscordBotConfig, listed: unknown[]) {
  if (globalCommandsMatch(listed) || Date.now() - lastGlobalRepair < 10 * 60_000) return
  lastGlobalRepair = Date.now()
  const response = await discordFetch(bot, `/applications/${bot.discordBotId}/commands`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(globalCommands), signal: AbortSignal.timeout(5000),
  }).catch(() => null)
  await response?.body?.cancel().catch(() => {})
}

async function readCommands(bot: DiscordBotConfig, guildId: string | null) {
  const key = guildId ?? 'dm'
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < FRESH_MS) return { commands: hit.commands, live: true }
  const [global, guild] = await Promise.all([
    list(bot, `/applications/${bot.discordBotId}/commands`),
    guildId ? list(bot, `/applications/${bot.discordBotId}/guilds/${guildId}/commands`) : Promise.resolve([]),
  ])
  if (global) void repairGlobalCommands(bot, global)
  if (!global || !guild) return { commands: fallbackCommands, live: false }
  // A server command with the same name as a global one is the one Discord shows in that server.
  const byName = new Map<string, RegisteredCommand>()
  for (const command of [...readRegisteredCommands(global), ...readRegisteredCommands(guild)]) byName.set(command.name, command)
  const commands = [...byName.values()]
  cache.set(key, { at: Date.now(), commands })
  if (cache.size > 500) cache.delete(cache.keys().next().value!)
  return { commands, live: true }
}

export async function buildHelp(bot: DiscordBotConfig, origin: string, payload: Record<string, unknown>, view: string | null, locale: Locale) {
  const guildId = isSnowflake(payload.guild_id) ? payload.guild_id : null
  const { commands, live } = await readCommands(bot, guildId)
  const path = (route: string) => `${origin}${route}`
  return helpMessage({
    locale, commands, view, live,
    links: { dashboard: guildId ? path(`/dashboard/${guildId}`) : path('/dashboard'), commands: path('/commands'), support: readSupportInvite() },
  })
}
