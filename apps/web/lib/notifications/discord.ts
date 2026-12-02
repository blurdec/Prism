import 'server-only'
import { createHash } from 'node:crypto'
import { isSnowflake } from '../../types/discord'
import type { NotificationConfig } from './config'
import type { TwitchDelivery, TwitchDeliveryResult } from './database'
import { isRecord, renderNotificationTemplate, type NotificationTemplate, type NotificationVariables } from './template'

const discord = 'https://discord.com/api/v10'
const viewChannel = 1n << 10n
const sendMessages = 1n << 11n
const embedLinks = 1n << 14n
const administrator = 1n << 3n

function discordFetch(config: NotificationConfig, path: string, init?: RequestInit) {
  return fetch(discord + path, {
    ...init,
    headers: { Authorization: `Bot ${config.discordBotToken}`, ...init?.headers },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3_000),
  })
}

async function discordRead(config: NotificationConfig, path: string): Promise<unknown> {
  const response = await discordFetch(config, path)
  if (response.status === 403 || response.status === 404) return null
  if (!response.ok) throw new Error('Discord read request failed')
  return response.json() as Promise<unknown>
}

function bits(value: unknown) {
  return typeof value === 'string' && /^\d{1,40}$/.test(value) ? BigInt(value) : 0n
}

function channelPermissions(guildId: string, memberId: string, memberRoles: unknown[], roles: unknown[], overwrites: unknown[]) {
  const groups = new Set(memberRoles.filter(isSnowflake))
  const allRoles = roles.filter(isRecord)
  let permissions = allRoles.reduce((combined, role) =>
    role.id === guildId || (isSnowflake(role.id) && groups.has(role.id)) ? combined | bits(role.permissions) : combined, 0n)

  if ((permissions & administrator) === administrator) return viewChannel | sendMessages | embedLinks

  const overrides = overwrites.filter(isRecord)
  const everyone = overrides.find(override => override.type === 0 && override.id === guildId)
  if (everyone) permissions = (permissions & ~bits(everyone.deny)) | bits(everyone.allow)

  let denied = 0n
  let allowed = 0n
  for (const override of overrides) {
    if (override.type !== 0 || !isSnowflake(override.id) || !groups.has(override.id)) continue
    denied |= bits(override.deny)
    allowed |= bits(override.allow)
  }
  permissions = (permissions & ~denied) | allowed

  const member = overrides.find(override => override.type === 1 && override.id === memberId)
  return member ? (permissions & ~bits(member.deny)) | bits(member.allow) : permissions
}

export async function canUseNotificationChannel(
  config: NotificationConfig, guildId: string, channelId: string, viewerId: string, requiresEmbed: boolean,
) {
  const channel = await discordRead(config, `/channels/${channelId}`)
  if (!isRecord(channel) || channel.guild_id !== guildId || (channel.type !== 0 && channel.type !== 5)
    || !Array.isArray(channel.permission_overwrites)) return false

  const [guild, roles, viewer, bot] = await Promise.all([
    discordRead(config, `/guilds/${guildId}`),
    discordRead(config, `/guilds/${guildId}/roles`),
    discordRead(config, `/guilds/${guildId}/members/${viewerId}`),
    discordRead(config, `/guilds/${guildId}/members/${config.discordBotId}`),
  ])
  if (!isRecord(guild) || !Array.isArray(roles) || !isRecord(viewer) || !Array.isArray(viewer.roles)
    || !isRecord(bot) || !Array.isArray(bot.roles)) return false

  const required = viewChannel | sendMessages | (requiresEmbed ? embedLinks : 0n)
  const viewerRequired = viewChannel | sendMessages
  const viewerPermissions = channelPermissions(guildId, viewerId, viewer.roles, roles, channel.permission_overwrites)
  const botPermissions = channelPermissions(guildId, config.discordBotId, bot.roles, roles, channel.permission_overwrites)
  return (guild.owner_id === viewerId || (viewerPermissions & viewerRequired) === viewerRequired)
    && (guild.owner_id === config.discordBotId || (botPermissions & required) === required)
}

function escapeDiscordText(value: string) {
  return value.replace(/[\\`*_{}\[\]()<>~|#]/g, '\\$&')
}

export function discordNotificationPayload(template: NotificationTemplate, variables: NotificationVariables, nonce: string) {
  const rendered = renderNotificationTemplate(template, {
    ...variables,
    streamer: escapeDiscordText(variables.streamer),
    title: escapeDiscordText(variables.title),
    game: escapeDiscordText(variables.game),
  })
  if (!rendered.content && !rendered.title && !rendered.description) return null

  return {
    ...(rendered.content && { content: rendered.content }),
    ...((rendered.title || rendered.description) && {
      embeds: [{
        ...(rendered.title && { title: rendered.title, url: variables.url }),
        ...(rendered.description && { description: rendered.description }),
        color: parseInt(rendered.color.slice(1), 16),
      }],
    }),
    allowed_mentions: { parse: [] as string[] },
    nonce,
    enforce_nonce: true,
  }
}

export async function sendDiscordNotification(
  config: NotificationConfig, delivery: TwitchDelivery, template: NotificationTemplate, variables: NotificationVariables,
): Promise<TwitchDeliveryResult> {
  const nonce = createHash('sha256').update(`${delivery.guildId}:${delivery.streamId}`).digest('hex').slice(0, 24)
  const payload = discordNotificationPayload(template, variables, nonce)
  if (!payload) return { state: 'failed' }

  try {
    const response = await discordFetch(config, `/channels/${delivery.channelId}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
    })
    if (response.status === 429) {
      const retry = Number(response.headers.get('retry-after') ?? '30')
      await response.body?.cancel().catch(() => {})
      return delivery.attempts < 5 ? { state: 'pending', retryAfter: Number.isFinite(retry) ? Math.max(5, Math.min(1_800, retry)) : 30 } : { state: 'failed' }
    }
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return { state: response.status >= 500 ? 'uncertain' : 'failed' }
    }
    const sent: unknown = await response.json()
    return isRecord(sent) && isSnowflake(sent.id) ? { state: 'sent', discordMessageId: sent.id } : { state: 'uncertain' }
  } catch {
    return { state: 'uncertain' }
  }
}
