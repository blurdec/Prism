import 'server-only'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { refreshWorkflowCommands, workflowNeedsSync } from '@/lib/community/commands'
import { readCommunitySettings } from '@/lib/community/database'
import { dashboardConfig } from '@/lib/dashboard/config'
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

// Sync Prism’s global definitions at most every ten minutes if Discord still has an older set.
async function repairGlobalCommands(bot: DiscordBotConfig, listed: unknown[]) {
  if (globalCommandsMatch(listed) || Date.now() - lastGlobalRepair < 10 * 60_000) return listed
  lastGlobalRepair = Date.now()
  const response = await discordFetch(bot, `/applications/${bot.discordBotId}/commands`, {
    method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(globalCommands), signal: AbortSignal.timeout(5000),
  }).catch(() => null)
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return listed }
  const repaired: unknown = await response.json().catch(() => null)
  return Array.isArray(repaired) ? repaired : listed
}

async function readCommands(bot: DiscordBotConfig, guildId: string | null) {
  const key = guildId ?? 'dm'
  const hit = cache.get(key)
  if (hit && Date.now() - hit.at < FRESH_MS) return { commands: hit.commands, live: true }
  const [global, guild] = await Promise.all([
    list(bot, `/applications/${bot.discordBotId}/commands?with_localizations=true`),
    guildId ? list(bot, `/applications/${bot.discordBotId}/guilds/${guildId}/commands`) : Promise.resolve([]),
  ])
  if (!global || !guild) return { commands: fallbackCommands, live: false }
  const config = dashboardConfig()
  const refreshGuild = async (guildId: string, existing: unknown[]) => {
    if (!config) return existing
    const settings = await readCommunitySettings(config, guildId).catch(() => null)
    if (!settings) return existing
    if (!workflowNeedsSync(existing, settings)) return existing
    await refreshWorkflowCommands(bot, guildId, settings, existing).catch(() => 'Unavailable')
    // List again even on a partial sync. Discord is the source of clickable command IDs.
    return await list(bot, `/applications/${bot.discordBotId}/guilds/${guildId}/commands`) ?? existing
  }
  const [currentGlobal, currentGuild] = await Promise.all([
    repairGlobalCommands(bot, global),
    guildId ? refreshGuild(guildId, guild) : Promise.resolve(guild),
  ])
  // A server command with the same name as a global one is the one Discord shows in that server.
  const byName = new Map<string, RegisteredCommand>()
  for (const command of [...readRegisteredCommands(currentGlobal), ...readRegisteredCommands(currentGuild)]) byName.set(command.name, command)
  const commands = [...byName.values()]
  cache.set(key, { at: Date.now(), commands })
  if (cache.size > 500) cache.delete(cache.keys().next().value!)
  return { commands, live: true }
}

const kept = new Map<string, number>()
/**
 * Runs after any slash command in a server, at most every ten minutes per server and instance: adds Prism's
 * global commands and this server's module commands to Discord if a release changed them, without deleting any.
 */
export async function keepCommandsCurrent(bot: DiscordBotConfig, guildId: string) {
  if (!isSnowflake(guildId) || Date.now() - (kept.get(guildId) ?? 0) < 10 * 60_000) return
  kept.set(guildId, Date.now())
  if (kept.size > 2000) kept.delete(kept.keys().next().value!)
  cache.delete(guildId)
  await readCommands(bot, guildId)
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
