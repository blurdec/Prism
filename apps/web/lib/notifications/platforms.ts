import { isSnowflake } from '../../types/discord'
import { isRecord, parseDiscordMessageTemplate, type NotificationTemplate } from './template'

export const notificationAccountLimit = 5
export const notificationPlatforms = ['twitch', 'youtube', 'tiktok', 'rss'] as const
export type NotificationPlatform = (typeof notificationPlatforms)[number]
export type ExternalPlatform = Exclude<NotificationPlatform, 'twitch'>
export const platformNames = { twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok', rss: 'RSS' } as const

export type ExternalRule = {
  guildId: string
  platform: ExternalPlatform
  source: string
  channelId: string
  enabled: boolean
  template: NotificationTemplate
  // YouTube only: also announce new uploads (not streams or premieres).
  uploads: boolean
}

export type ExternalLiveEvent = {
  platform: ExternalPlatform
  source: string
  streamId: string
  streamer: string
  title: string
  // Upload alerts go only to accounts with uploads turned on; streamId is "up-<videoId>".
  kind?: 'upload'
  // RSS items link to their own page.
  url?: string
}

export const uploadPrefix = 'up-'

export function sourceId(platform: ExternalPlatform, value: unknown) {
  if (typeof value !== 'string') return null
  const source = value.trim()
  if (platform === 'rss') return feedUrl(source)
  if (platform === 'youtube') return /^UC[A-Za-z0-9_-]{22}$/.test(source) ? source : null
  const username = source.replace(/^@/, '').toLowerCase()
  return /^[a-z0-9_][a-z0-9_.]{0,23}$/.test(username) && !username.endsWith('.') ? username : null
}

export function parseExternalRule(value: unknown): ExternalRule | null {
  const keys = Object.keys(value ?? {}).length
  if (!isRecord(value) || (keys !== 6 && !(keys === 7 && 'uploads' in value))) return null
  const { platform, guildId, channelId, enabled } = value
  const uploads = value.uploads ?? false
  if (typeof uploads !== 'boolean' || (uploads && platform !== 'youtube')) return null
  if ((platform !== 'youtube' && platform !== 'tiktok' && platform !== 'rss') || !isSnowflake(guildId)
    || !isSnowflake(channelId) || typeof enabled !== 'boolean') return null
  const source = sourceId(platform, value.source)
  const template = parseDiscordMessageTemplate(value.template)
  return source && template ? { platform, guildId, source, channelId, enabled, template, uploads } : null
}

export function liveUrl(event: Pick<ExternalLiveEvent, 'platform' | 'source' | 'streamId'> & { url?: string | null }) {
  if (event.platform === 'rss') return event.url || event.source
  return event.platform === 'youtube'
    ? 'https://www.youtube.com/watch?v=' + encodeURIComponent(event.streamId.startsWith(uploadPrefix) ? event.streamId.slice(uploadPrefix.length) : event.streamId)
    : 'https://www.tiktok.com/@' + encodeURIComponent(event.source) + '/live'
}

/** A public https feed address: no credentials, ports, IP literals or private host names. */
export function feedUrl(value: string) {
  if (!value || value.length > 500 || /\s/.test(value)) return null
  try {
    const url = new URL(value)
    const host = url.hostname.toLowerCase()
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !host.includes('.') || /^[\d.]+$/.test(host)
      || host.includes(':') || host.startsWith('[') || /(^|\.)(localhost|local|internal|lan|home|arpa)$/.test(host)) return null
    url.hash = ''
    const normalized = url.toString()
    return normalized.length <= 500 ? normalized : null
  } catch {
    return null
  }
}
