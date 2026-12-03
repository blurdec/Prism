import 'server-only'
import { cache } from 'react'
import { readAutoMod } from '@/lib/discord/automod'
import { discordRead, readChannelPermissionContext, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { dashboardConfig } from './config'
import { readLiveOverview } from './live-overview'
import { readMemberActivity } from './member-activity'
import type { CheckResult } from './needs-attention'
import { auditPermissions, type PermissionIssue } from './permission-audit'

function botConfig(): DiscordBotConfig | null {
  const discordBotId = process.env.DISCORD_APPLICATION_ID?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  return discordBotToken && isSnowflake(discordBotId) ? { discordBotId, discordBotToken } : null
}

/** One Discord snapshot per request, shared by Server status, Members and Needs attention. */
export const getLiveOverview = cache(readLiveOverview)

/** Shared by Setup & permissions and the Overview summary so both report the same findings. */
export const getPermissionAudit = cache(async (guildId: string, viewerId: string): Promise<CheckResult<PermissionIssue[]>> => {
  const config = botConfig()
  if (!config) return { state: 'unconfigured' }
  try {
    const context = await readChannelPermissionContext(config, guildId, viewerId)
    if (!context) return { state: 'unavailable' }
    return { state: 'ready', value: auditPermissions(context, guildId, config.discordBotId) }
  } catch {
    return { state: 'unavailable' }
  }
})

export const getAutoModState = cache(async (guildId: string): Promise<CheckResult<{ kind: string; enabled: boolean }[]>> => {
  const config = botConfig()
  if (!config) return { state: 'unconfigured' }
  try {
    const rules = await readAutoMod(config, guildId)
    return { state: 'ready', value: rules.map(rule => ({ kind: rule.kind, enabled: rule.enabled })) }
  } catch {
    return { state: 'unavailable' }
  }
})

/** Display names for up to five audit-log actors in this guild; unknown members fall back to their ID in the UI. */
export const getMemberNames = cache(async (guildId: string, ids: string): Promise<Record<string, string>> => {
  const config = botConfig()
  const list = [...new Set(ids.split(',').filter(isSnowflake))].slice(0, 5)
  if (!config || !list.length) return {}
  const entries = await Promise.all(list.map(async id => {
    try {
      const member = await discordRead(config, `/guilds/${guildId}/members/${id}`)
      if (!isRecord(member) || !isRecord(member.user)) return null
      const name = [member.nick, member.user.global_name, member.user.username].find(value => typeof value === 'string' && value.length > 0)
      return typeof name === 'string' ? [id, name] as const : null
    } catch {
      return null
    }
  }))
  return Object.fromEntries(entries.filter(entry => entry !== null))
})

/** Member events for the last 7 UTC days, shared by the Members card and Membership activity. null = can't read. */
export const getMemberActivity = cache(async (guildId: string) => {
  const config = dashboardConfig()
  if (!config) return null
  return readMemberActivity(config, guildId).catch(() => null)
})
