import { isSnowflake } from '../../types/discord'
import { isRecord, parseDiscordMessageTemplate, type NotificationTemplate } from './template'

export const notificationAccountLimit = 5
export const notificationPlatforms = ['twitch', 'youtube', 'tiktok'] as const
export type NotificationPlatform = (typeof notificationPlatforms)[number]
export type ExternalPlatform = Exclude<NotificationPlatform, 'twitch'>
export const platformNames = { twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok' } as const

export type ExternalRule = {
  guildId: string
  platform: ExternalPlatform
  source: string
  channelId: string
  enabled: boolean
  template: NotificationTemplate
}

export type ExternalLiveEvent = {
  platform: ExternalPlatform
  source: string
  streamId: string
  streamer: string
  title: string
}

export function sourceId(platform: ExternalPlatform, value: unknown) {
  if (typeof value !== 'string') return null
  const source = value.trim()
  if (platform === 'youtube') return /^UC[A-Za-z0-9_-]{22}$/.test(source) ? source : null
  const username = source.replace(/^@/, '').toLowerCase()
  return /^[a-z0-9_][a-z0-9_.]{0,23}$/.test(username) && !username.endsWith('.') ? username : null
}

export function parseExternalRule(value: unknown): ExternalRule | null {
  if (!isRecord(value) || Object.keys(value).length !== 6) return null
  const { platform, guildId, channelId, enabled } = value
  if ((platform !== 'youtube' && platform !== 'tiktok') || !isSnowflake(guildId)
    || !isSnowflake(channelId) || typeof enabled !== 'boolean') return null
  const source = sourceId(platform, value.source)
  const template = parseDiscordMessageTemplate(value.template)
  return source && template ? { platform, guildId, source, channelId, enabled, template } : null
}

export function liveUrl(event: Pick<ExternalLiveEvent, 'platform' | 'source' | 'streamId'>) {
  return event.platform === 'youtube'
    ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(event.streamId)
    : 'https://www.tiktok.com/@' + encodeURIComponent(event.source) + '/live'
}
