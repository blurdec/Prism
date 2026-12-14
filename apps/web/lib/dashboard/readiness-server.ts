import 'server-only'
import { cache } from 'react'
import { readCommunitySettings } from '@/lib/community/database'
import { readGreetings } from '@/lib/greetings/database'
import { discordRead, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { readSafetySettings } from '@/lib/safety/database'
import { isSnowflake } from '@/types/discord'
import { dashboardConfig, discordOAuthConfig } from './config'
import { inviteTrackingEnabled } from './invite-tracking-server'
import { getMemberWorkerState } from './member-worker-health'
import { getDatabaseSchedulerState } from '../community/database-scheduler'
import type { CheckResult } from './needs-attention'
import { evaluateReadiness, musicWorkerState, readInteractions, readIntents, type ModuleReadiness } from './readiness'
import { readShardReport } from '@/lib/status/shard-database'
import { readMusicEnabled } from './database'
import { notificationBaseConfig, notificationConfig } from '@/lib/notifications/config'
import { readAlertCounts } from '@/lib/notifications/database'

function botConfig(): DiscordBotConfig | null {
  const discordBotId = process.env.DISCORD_APPLICATION_ID?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  return discordBotToken && isSnowflake(discordBotId) ? { discordBotId, discordBotToken } : null
}

const quiet = <T,>(promise: Promise<T>) => promise.catch(() => undefined)

/** Read-only go-live check for one server. Reads Discord, module settings, and the gateway report. */
export const getReadiness = cache(async (guildId: string): Promise<CheckResult<ModuleReadiness[]>> => {
  const bot = botConfig()
  if (!bot) return { state: 'unconfigured' }
  const config = dashboardConfig()
  const notifications = notificationBaseConfig()
  try {
    const [application, guild, roles, member, channels, memberWorker, scheduler, safety, community, greetings, shardReport, musicEnabled, alertCounts, inviteTracking] = await Promise.all([
      quiet(discordRead(bot, '/applications/@me')),
      discordRead(bot, `/guilds/${guildId}`),
      discordRead(bot, `/guilds/${guildId}/roles`),
      discordRead(bot, `/guilds/${guildId}/members/${bot.discordBotId}`),
      discordRead(bot, `/guilds/${guildId}/channels`),
      getMemberWorkerState(),
      getDatabaseSchedulerState(),
      config ? quiet(readSafetySettings(config, guildId)) : undefined,
      config ? quiet(readCommunitySettings(config, guildId)) : undefined,
      config ? quiet(readGreetings(config, guildId)) : undefined,
      readShardReport(),
      config ? quiet(readMusicEnabled(config, guildId)) : undefined,
      notifications ? quiet(readAlertCounts(notifications, guildId)) : undefined,
      config ? quiet(inviteTrackingEnabled(config, guildId)) : undefined,
    ])
    if (!isRecord(guild) || !Array.isArray(roles) || !isRecord(member) || !Array.isArray(member.roles) || !Array.isArray(channels))
      return { state: 'unavailable' }
    return {
      state: 'ready',
      value: evaluateReadiness({
        platform: {
          interactions: readInteractions(application, discordOAuthConfig()?.origin ?? null),
          intents: readIntents(application),
          memberWorker,
          scheduler,
          musicWorker: musicWorkerState(shardReport),
          musicSources: shardReport.mode === 'live' ? shardReport.music?.sources ?? null : null,
          ttsVoice: shardReport.mode === 'live' ? shardReport.music?.tts ?? null : null,
          musicQueue: shardReport.mode === 'live' ? shardReport.music?.queue ?? null : null,
          reach: shardReport.mode === 'live' || shardReport.mode === 'stale' ? shardReport.reach ?? null : null,
          database: !!config && safety !== undefined && community !== undefined && greetings !== undefined && musicEnabled !== undefined,
        },
        guild: { guildId, botId: bot.discordBotId, ownerId: guild.owner_id, roles, botRoles: member.roles, channels },
        safety: safety ?? null, community: community ?? null, greetings: greetings ?? [], musicEnabled: musicEnabled ?? false, inviteTracking: inviteTracking ?? null,
        alerts: { counts: alertCounts ?? null, keys: { twitch: !!notificationConfig(notifications), youtube: !!notifications?.youtubeApiKey, tiktok: !!notifications?.tiktokRelaySecret } },
      }),
    }
  } catch {
    return { state: 'unavailable' }
  }
})
