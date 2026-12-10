import { isSnowflake } from '../../types/discord'
import type { LogEventGroup, ServerLogs } from './settings'

// Events the Member Worker forwards in addition to join/leave. Message text is only carried so it can be
// shown once in the log channel; Prism never writes it to the database.
export type SafetyEvent =
  | { kind: 'member-roles'; id: string; userId: string; added: string[]; removed: string[]; roles: string[] }
  | { kind: 'message-delete'; id: string; channelId: string; messageId: string; authorId: string | null; authorRoles: string[]; bot: boolean; content: string | null }
  | { kind: 'message-edit'; id: string; channelId: string; messageId: string; authorId: string; authorRoles: string[]; bot: boolean; before: string | null; after: string | null }
  | { kind: 'channel'; id: string; action: 'create' | 'update' | 'delete'; channelId: string; name: string; type: number; parentId: string | null }
  | { kind: 'autorole'; id: string; userId: string }
  | { kind: 'voice-log'; id: string; userId: string; joinedId: string | null; leftId: string | null }

export const maxForwardedText = 1_000

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
const eventId = (value: unknown): value is string => typeof value === 'string' && /^[a-z0-9:-]{1,96}$/.test(value)
const ids = (value: unknown, limit = 250): value is string[] => Array.isArray(value) && value.length <= limit && value.every(isSnowflake)
const text = (value: unknown): value is string | null => value === null || (typeof value === 'string' && value.length <= maxForwardedText)

export function parseSafetyEvent(value: unknown): SafetyEvent | null {
  if (!isRecord(value) || !eventId(value.id)) return null
  const { id } = value
  switch (value.kind) {
    case 'member-roles':
      return isSnowflake(value.userId) && ids(value.added) && ids(value.removed) && ids(value.roles) && (value.added.length || value.removed.length)
        ? { kind: 'member-roles', id, userId: value.userId, added: value.added, removed: value.removed, roles: value.roles } : null
    case 'message-delete':
      return isSnowflake(value.channelId) && isSnowflake(value.messageId) && (value.authorId === null || isSnowflake(value.authorId))
        && ids(value.authorRoles) && typeof value.bot === 'boolean' && text(value.content)
        ? { kind: 'message-delete', id, channelId: value.channelId, messageId: value.messageId, authorId: value.authorId,
          authorRoles: value.authorRoles, bot: value.bot, content: value.content } : null
    case 'message-edit':
      return isSnowflake(value.channelId) && isSnowflake(value.messageId) && isSnowflake(value.authorId) && ids(value.authorRoles)
        && typeof value.bot === 'boolean' && text(value.before) && text(value.after)
        ? { kind: 'message-edit', id, channelId: value.channelId, messageId: value.messageId, authorId: value.authorId,
          authorRoles: value.authorRoles, bot: value.bot, before: value.before, after: value.after } : null
    case 'channel':
      return (value.action === 'create' || value.action === 'update' || value.action === 'delete') && isSnowflake(value.channelId)
        && typeof value.name === 'string' && value.name.length >= 1 && value.name.length <= 100
        && typeof value.type === 'number' && Number.isInteger(value.type) && value.type >= 0 && value.type <= 20
        && (value.parentId === null || isSnowflake(value.parentId))
        ? { kind: 'channel', id, action: value.action, channelId: value.channelId, name: value.name, type: value.type, parentId: value.parentId } : null
    case 'voice-log':
      return isSnowflake(value.userId) && (value.joinedId === null || isSnowflake(value.joinedId)) && (value.leftId === null || isSnowflake(value.leftId))
        && value.joinedId !== value.leftId
        ? { kind: 'voice-log', id, userId: value.userId, joinedId: value.joinedId, leftId: value.leftId } : null
    case 'autorole':
      return isSnowflake(value.userId) ? { kind: 'autorole', id, userId: value.userId } : null
    default:
      return null
  }
}

export type LoggedEvent =
  | Exclude<SafetyEvent, { kind: 'autorole' }>
  | { kind: 'join' | 'leave'; id: string; userId: string; bot: boolean }

export function eventGroup(event: LoggedEvent): LogEventGroup {
  if (event.kind === 'message-delete' || event.kind === 'message-edit') return 'messages'
  if (event.kind === 'join' || event.kind === 'leave') return 'members'
  if (event.kind === 'member-roles') return 'roles'
  if (event.kind === 'voice-log') return 'voice'
  return 'channels'
}

export function shouldLog(settings: ServerLogs, event: LoggedEvent) {
  if (!settings.channelId || !settings.events[eventGroup(event)]) return false
  // Never log activity in the log channel itself, which would loop on Prism's own posts.
  const channelId = event.kind === 'message-delete' || event.kind === 'message-edit' ? event.channelId
    : event.kind === 'channel' ? event.channelId : event.kind === 'voice-log' ? event.joinedId ?? event.leftId : null
  if (channelId && (channelId === settings.channelId || settings.ignoredChannelIds.includes(channelId))) return false
  if (event.kind === 'channel' && event.parentId && settings.ignoredChannelIds.includes(event.parentId)) return false
  const roles = event.kind === 'message-delete' || event.kind === 'message-edit' ? event.authorRoles
    : event.kind === 'member-roles' ? event.roles : []
  return !roles.some(role => settings.ignoredRoleIds.includes(role))
}

function clip(value: string, size: number) {
  return value.length > size ? value.slice(0, size - 1).replace(/[\uD800-\uDBFF]$/, '') + '…' : value
}

function quote(value: string | null) {
  if (value === null) return '_Content unavailable. Prism did not have this message cached or Message Content is off._'
  if (!value) return '_No text_'
  return '```\n' + clip(value.replaceAll('```', '`​``'), 990) + '\n```'
}

const colors = { messages: 0xf59e0b, members: 0x22d3ee, roles: 0xa78bfa, channels: 0x34d399, voice: 0x60a5fa } as const
const mention = (id: string) => '<@' + id + '>'

export function logMessagePayload(event: LoggedEvent, nonce: string) {
  const group = eventGroup(event)
  let title: string
  let description: string
  const fields: { name: string; value: string; inline?: boolean }[] = []
  switch (event.kind) {
    case 'join': title = event.bot ? 'Bot added' : 'Member joined'; description = mention(event.userId); break
    case 'leave': title = event.bot ? 'Bot removed' : 'Member left'; description = mention(event.userId); break
    case 'member-roles':
      title = 'Member roles changed'; description = mention(event.userId)
      if (event.added.length) fields.push({ name: 'Added', value: clip(event.added.map(id => '<@&' + id + '>').join(' '), 1024) })
      if (event.removed.length) fields.push({ name: 'Removed', value: clip(event.removed.map(id => '<@&' + id + '>').join(' '), 1024) })
      break
    case 'message-delete':
      title = 'Message deleted'
      description = (event.authorId ? mention(event.authorId) : 'Unknown author') + ' in <#' + event.channelId + '>\n' + quote(event.content)
      break
    case 'message-edit':
      title = 'Message edited'
      description = mention(event.authorId) + ' in <#' + event.channelId + '>'
      fields.push({ name: 'Before', value: quote(event.before) }, { name: 'After', value: quote(event.after) })
      break
    case 'voice-log':
      title = event.joinedId && event.leftId ? 'Moved voice channel' : event.joinedId ? 'Joined voice channel' : 'Left voice channel'
      description = mention(event.userId) + (event.joinedId && event.leftId ? ' moved from <#' + event.leftId + '> to <#' + event.joinedId + '>'
        : event.joinedId ? ' joined <#' + event.joinedId + '>' : ' left <#' + event.leftId + '>')
      fields.push({ name: 'ID', value: event.userId, inline: true })
      break
    case 'channel':
      title = { create: 'Channel created', update: 'Channel updated', delete: 'Channel deleted' }[event.action]
      description = (event.action === 'delete' ? '#' + clip(event.name, 100) : '<#' + event.channelId + '> (#' + clip(event.name, 100) + ')')
      break
  }
  return {
    nonce, enforce_nonce: true, allowed_mentions: { parse: [] },
    embeds: [{ title, description: clip(description, 4096), color: colors[group], fields, timestamp: new Date().toISOString(),
      footer: { text: 'Prism server log' } }],
  }
}
