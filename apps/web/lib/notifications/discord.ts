import 'server-only'
import { createHash } from 'node:crypto'
import { isSnowflake } from '../../types/discord'
import type { NotificationBaseConfig } from './config'
import type { TwitchDelivery, TwitchDeliveryResult } from './database'
import { isRecord, renderNotificationTemplate, type NotificationTemplate, type NotificationVariables } from './template'

export type DiscordBotConfig = Pick<NotificationBaseConfig, 'discordBotToken' | 'discordBotId'>

const discord = 'https://discord.com/api/v10'
const viewChannel = 1n << 10n
const sendMessages = 1n << 11n
const embedLinks = 1n << 14n
const administrator = 1n << 3n

export function discordFetch(config: DiscordBotConfig, path: string, init?: RequestInit) {
  return fetch(discord + path, {
    ...init,
    headers: { Authorization: `Bot ${config.discordBotToken}`, ...init?.headers },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3_000),
  })
}

export async function discordRead(config: DiscordBotConfig, path: string): Promise<unknown> {
  const response = await discordFetch(config, path)
  if (response.status === 403 || response.status === 404) return null
  if (!response.ok) throw new Error('Discord read request failed')
  return response.json() as Promise<unknown>
}

function bits(value: unknown) {
  return typeof value === 'string' && /^\d{1,40}$/.test(value) ? BigInt(value) : 0n
}

export function channelPermissions(guildId: string, memberId: string, memberRoles: unknown[], roles: unknown[], overwrites: unknown[]) {
  const groups = new Set(memberRoles.filter(isSnowflake))
  const allRoles = roles.filter(isRecord)
  let permissions = allRoles.reduce((combined, role) =>
    role.id === guildId || (isSnowflake(role.id) && groups.has(role.id)) ? combined | bits(role.permissions) : combined, 0n)

  if ((permissions & administrator) === administrator) return (1n << 64n) - 1n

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

export async function readChannelPermissionContext(config: DiscordBotConfig, guildId: string, viewerId: string) {
  const [guild, roles, viewer, bot] = await Promise.all([
    discordRead(config, `/guilds/${guildId}`),
    discordRead(config, `/guilds/${guildId}/roles`),
    discordRead(config, `/guilds/${guildId}/members/${viewerId}`),
    discordRead(config, `/guilds/${guildId}/members/${config.discordBotId}`),
  ])
  if (!isRecord(guild) || !Array.isArray(roles) || !isRecord(viewer) || !Array.isArray(viewer.roles)
    || !isRecord(bot) || !Array.isArray(bot.roles)) return null

  return { ownerId: guild.owner_id, roles, viewerRoles: viewer.roles, botRoles: bot.roles }
}

function supportsTextMessages(channel: unknown, guildId: string, guildScoped: boolean) {
  return isRecord(channel) && (channel.guild_id === guildId || (guildScoped && channel.guild_id === undefined))
    && (channel.type === 0 || channel.type === 5) && Array.isArray(channel.permission_overwrites)
    ? { id: channel.id, name: channel.name, overwrites: channel.permission_overwrites as unknown[] } : null
}

function hasChannelAccess(
  config: DiscordBotConfig, guildId: string, viewerId: string, overwrites: unknown[],
  context: NonNullable<Awaited<ReturnType<typeof readChannelPermissionContext>>>,
  requiresEmbed: boolean, requireViewerEmbed: boolean,
) {
  const required = viewChannel | sendMessages | (requiresEmbed ? embedLinks : 0n)
  const viewerRequired = viewChannel | sendMessages | (requiresEmbed && requireViewerEmbed ? embedLinks : 0n)
  const viewerPermissions = channelPermissions(guildId, viewerId, context.viewerRoles, context.roles, overwrites)
  const botPermissions = channelPermissions(guildId, config.discordBotId, context.botRoles, context.roles, overwrites)
  return (context.ownerId === viewerId || (viewerPermissions & viewerRequired) === viewerRequired)
    && (context.ownerId === config.discordBotId || (botPermissions & required) === required)
}

export async function canUseNotificationChannel(
  config: DiscordBotConfig, guildId: string, channelId: string, viewerId: string, requiresEmbed: boolean,
  requireViewerEmbed = false,
) {
  const channel = supportsTextMessages(await discordRead(config, `/channels/${channelId}`), guildId, false)
  if (!channel) return false

  const context = await readChannelPermissionContext(config, guildId, viewerId)
  return !!context && hasChannelAccess(config, guildId, viewerId, channel.overwrites, context, requiresEmbed, requireViewerEmbed)
}

export async function listMessageChannels(config: DiscordBotConfig, guildId: string, viewerId: string) {
  const [channels, context] = await Promise.all([
    discordRead(config, `/guilds/${guildId}/channels`),
    readChannelPermissionContext(config, guildId, viewerId),
  ])
  if (!Array.isArray(channels) || !context) return []

  return channels.flatMap(entry => {
    const channel = supportsTextMessages(entry, guildId, true)
    if (!channel || !isSnowflake(channel.id) || typeof channel.name !== 'string' || !channel.name
      || !hasChannelAccess(config, guildId, viewerId, channel.overwrites, context, false, false)) return []
    return [{ id: channel.id, name: channel.name, canEmbed: hasChannelAccess(config, guildId, viewerId, channel.overwrites, context, true, true) }]
  })
}

export async function listEmbedChannels(config: DiscordBotConfig, guildId: string, viewerId: string) {
  const channels = await listMessageChannels(config, guildId, viewerId)
  return channels.filter(channel => channel.canEmbed).map(({ id, name }) => ({ id, name }))
}

export async function listVisibleGuildChannels(config: DiscordBotConfig, guildId: string, viewerId: string) {
  const [channels, context] = await Promise.all([
    discordRead(config, `/guilds/${guildId}/channels`),
    readChannelPermissionContext(config, guildId, viewerId),
  ])
  if (!Array.isArray(channels) || !context) return null

  return channels.flatMap(channel => {
    if (!isRecord(channel) || !isSnowflake(channel.id) || typeof channel.name !== 'string'
      || typeof channel.type !== 'number' || !Array.isArray(channel.permission_overwrites)) return []
    const overrides: unknown[] = channel.permission_overwrites
    const visible = (id: string, roles: unknown[]) => context.ownerId === id
      || (channelPermissions(guildId, id, roles, context.roles, overrides) & viewChannel) !== 0n
    if (!visible(viewerId, context.viewerRoles) || !visible(config.discordBotId, context.botRoles)) return []
    return [{ id: channel.id, name: channel.name, type: channel.type,
      parentId: isSnowflake(channel.parent_id) ? channel.parent_id : null,
      slowmode: typeof channel.rate_limit_per_user === 'number' ? channel.rate_limit_per_user : 0,
    }]
  })
}

export async function listGuildRoles(config: DiscordBotConfig, guildId: string) {
  const roles = await discordRead(config, `/guilds/${guildId}/roles`)
  if (!Array.isArray(roles)) return null
  return roles.flatMap(role => isRecord(role) && isSnowflake(role.id) && typeof role.name === 'string'
    && typeof role.position === 'number' && typeof role.managed === 'boolean'
    ? [{ id: role.id, name: role.name, position: role.position, managed: role.managed,
      color: isRecord(role.colors) && typeof role.colors.primary_color === 'number' ? role.colors.primary_color
        : typeof role.color === 'number' ? role.color : 0,
      permissions: bits(role.permissions).toString(),
    }] : [])
    .sort((a, b) => b.position - a.position)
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
  config: DiscordBotConfig, delivery: Pick<TwitchDelivery, 'guildId' | 'streamId' | 'channelId' | 'attempts'>,
  template: NotificationTemplate, variables: NotificationVariables, nonceScope?: string,
): Promise<TwitchDeliveryResult> {
  const nonce = createHash('sha256').update(`${nonceScope ? nonceScope + ':' : ''}${delivery.guildId}:${delivery.streamId}`).digest('hex').slice(0, 24)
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
