import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'
import { isRecord, managerModules, readCommunity, type StaffModule } from './settings'

// Wave 3 staff management: members with a Prism Manager role can open chosen dashboard modules without
// Manage Server. Roles are read from Discord through the bot on every request, never trusted from the client.

async function memberRoles(bot: DiscordBotConfig, guildId: string, userId: string) {
  const response = await discordFetch(bot, `/guilds/${guildId}/members/${userId}`).catch(() => null)
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return null }
  const member: unknown = await response.json().catch(() => null)
  return isRecord(member) && Array.isArray(member.roles) ? member.roles.filter(isSnowflake) : null
}

// Modules the viewer may open in one server as a Manager, or an empty list.
export async function readManagerAccess(config: DashboardConfig, bot: DiscordBotConfig, guildId: string, viewerId: string): Promise<StaffModule[]> {
  const sql = database(config)
  const [row] = await sql<{ settings_json: unknown }[]>`select settings_json from prism.guilds where guild_id = ${guildId}`.signal(AbortSignal.timeout(2_500))
  const staff = row ? readCommunity(row.settings_json).staff : null
  if (!staff?.managers.length) return []
  const roles = await memberRoles(bot, guildId, viewerId)
  return roles ? managerModules(staff, roles) : []
}

// Servers (among those the viewer is in but cannot manage) where the viewer holds a Manager role. Checks at most 10.
export async function managerGuildIds(config: DashboardConfig, bot: DiscordBotConfig, guildIds: string[], viewerId: string) {
  if (!guildIds.length) return []
  const sql = database(config)
  const rows = await sql<{ guild_id: string }[]>`
    select guild_id from prism.guilds where guild_id = any(${guildIds.slice(0, 200)}::text[])
      and jsonb_typeof(settings_json->'staff'->'managers') = 'array' and jsonb_array_length(settings_json->'staff'->'managers') > 0
    limit 10
  `.signal(AbortSignal.timeout(2_500))
  const checked = await Promise.all(rows.map(async row =>
    (await readManagerAccess(config, bot, row.guild_id, viewerId).catch((): StaffModule[] => [])).length ? row.guild_id : null))
  return checked.filter((id): id is string => id !== null)
}
