import 'server-only'
import type { Authorized } from '@/lib/safety/request'
import * as db from './database'
import { desiredGuildCommands, syncGuildCommands } from './commands'
import { defaultCommunity, type CommunityChange, type CommunitySettings } from './settings'

// Shared save path for Wave 3 modules: stores the module in prism.guilds.settings_json (with an audit row)
// and, for modules with slash commands, makes the server's commands match.
export async function saveToolModule(auth: Authorized, change: CommunityChange, syncCommands: boolean) {
  const stored = await db.readCommunitySettings(auth.config, auth.guildId)
  await db.saveCommunityModule(auth.config, auth.guildId, auth.guildName, auth.viewer.id, change)
  if (!syncCommands) return null
  const next = { ...(stored ?? defaultCommunity()), [change.module]: change.settings } as CommunitySettings
  return syncGuildCommands(auth.bot, auth.guildId, desiredGuildCommands(next))
    .catch(() => 'Saved, but Prism could not update the server’s slash commands. Save again to retry.')
}

export const settingsOrDefault = (settings: CommunitySettings | null | undefined) => settings ?? defaultCommunity()
