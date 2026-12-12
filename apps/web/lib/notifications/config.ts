import 'server-only'
import { isSnowflake } from '../../types/discord'
import { siteUrl } from '../site-metadata'

export function notificationBaseConfig() {
  const databaseUrl = process.env.SUPABASE_DATABASE_URL?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  const discordBotId = process.env.DISCORD_APPLICATION_ID?.trim()
  if (!databaseUrl || !discordBotToken || !isSnowflake(discordBotId)) return null

  try {
    const database = new URL(databaseUrl)
    if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.hostname || !database.password) return null
    const tiktokRelaySecret = process.env.TIKTOK_LIVE_RELAY_SECRET?.trim()
    return {
      databaseUrl, discordBotToken, discordBotId,
      youtubeApiKey: process.env.YOUTUBE_DATA_API_KEY?.trim() || null,
      tiktokRelaySecret: tiktokRelaySecret && /^[a-f\d]{64}$/i.test(tiktokRelaySecret) ? tiktokRelaySecret : null,
      // Queued alerts and YouTube checks run on each community-tick: from pg_cron in the database every minute (it calls
      // the Production site), the Member Worker every minute, the scheduled GitHub Action, or a cron job with CRON_SECRET.
      schedulerConfigured: process.env.VERCEL_ENV === 'production' || !!process.env.CRON_SECRET?.trim()
        || (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32,
    }
  } catch {
    return null
  }
}

export function notificationConfig(base = notificationBaseConfig()) {
  const twitchClientId = process.env.TWITCH_CLIENT_ID?.trim()
  const twitchClientSecret = process.env.TWITCH_CLIENT_SECRET?.trim()
  const eventSubSecret = process.env.TWITCH_EVENTSUB_SECRET
  if (!base || !twitchClientId || !twitchClientSecret || !eventSubSecret || !/^[ -~]{10,100}$/.test(eventSubSecret)) return null
  return { ...base, twitchClientId, twitchClientSecret, eventSubSecret, callback: new URL('/api/webhooks/twitch', siteUrl).href }
}

export type NotificationBaseConfig = NonNullable<ReturnType<typeof notificationBaseConfig>>
export type NotificationConfig = NonNullable<ReturnType<typeof notificationConfig>>
