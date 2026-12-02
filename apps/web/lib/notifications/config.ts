import 'server-only'
import { isSnowflake } from '../../types/discord'
import { siteUrl } from '../site-metadata'

export function notificationConfig() {
  const databaseUrl = process.env.SUPABASE_DATABASE_URL?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  const discordBotId = process.env.DISCORD_APPLICATION_ID?.trim()
  const twitchClientId = process.env.TWITCH_CLIENT_ID?.trim()
  const twitchClientSecret = process.env.TWITCH_CLIENT_SECRET?.trim()
  const eventSubSecret = process.env.TWITCH_EVENTSUB_SECRET
  if (!databaseUrl || !discordBotToken || !isSnowflake(discordBotId)
    || !twitchClientId || !twitchClientSecret || !eventSubSecret || !/^[ -~]{10,100}$/.test(eventSubSecret)) return null

  try {
    const database = new URL(databaseUrl)
    if (!['postgres:', 'postgresql:'].includes(database.protocol) || !database.hostname || !database.password) return null
    return {
      databaseUrl, discordBotToken, discordBotId, twitchClientId, twitchClientSecret, eventSubSecret,
      callback: new URL('/api/webhooks/twitch', siteUrl).href,
    }
  } catch {
    return null
  }
}

export type NotificationConfig = NonNullable<ReturnType<typeof notificationConfig>>
