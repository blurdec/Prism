import { channelPermissions, permissionBits as p } from '@/lib/discord/permissions'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export type HoneypotSettings = { enabled: boolean; watchChannelId: string | null; alertChannelId: string | null }
export type HoneypotReport = HoneypotSettings & { lastAlertAt: string | null; lastError: string | null }
export const defaultHoneypot: HoneypotReport = { enabled: false, watchChannelId: null, alertChannelId: null, lastAlertAt: null, lastError: null }

export function parseHoneypotSettings(value: unknown): HoneypotSettings | null {
  if (!isRecord(value) || Object.keys(value).length !== 3) return null
  const { enabled, watchChannelId, alertChannelId } = value
  if (typeof enabled !== 'boolean' || (watchChannelId !== null && !isSnowflake(watchChannelId))
    || (alertChannelId !== null && !isSnowflake(alertChannelId))
    || (watchChannelId !== null && watchChannelId === alertChannelId)
    || (enabled && (!watchChannelId || !alertChannelId))) return null
  return { enabled, watchChannelId, alertChannelId }
}

export function privateHoneypotChannel(guildId: string, roles: unknown[], overwrites: unknown[]) {
  // Compute access for a member without any custom roles. The sentinel cannot match a Discord member override.
  return roles.some(role => isRecord(role) && role.id === guildId && typeof role.permissions === 'string' && /^\d{1,40}$/.test(role.permissions))
    && (channelPermissions(guildId, '0', [], roles, overwrites) & p.VIEW_CHANNEL) === 0n
}

export function honeypotAlert(guildId: string, channelId: string, messageId: string, nonce: string) {
  return {
    content: 'A message was posted in the watched channel. Review the event in Discord: https://discord.com/channels/'
      + guildId + '/' + channelId + '/' + messageId,
    allowed_mentions: { parse: [] },
    nonce,
    enforce_nonce: true,
    flags: 4, // Suppress link embeds so Discord does not include a preview of the message.
  }
}
