import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export type ReactionRole = {
  channelId: string; messageId: string; roleId: string; key: string; enabled: boolean
}
type ReactionReference = { key: string; api: string }
type AddRole = Omit<ReactionRole, 'enabled' | 'key'> & { action: 'add'; reaction: ReactionReference }
type RemoveRole = Pick<ReactionRole, 'channelId' | 'messageId' | 'key'> & { action: 'remove' }
export type ReactionRoleChange = AddRole | RemoveRole
export type ReactionRoleEvent = Pick<ReactionRole, 'channelId' | 'messageId' | 'key'> & { guildId: string; userId: string; action: 'add' | 'remove' }

const segmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })
const validKey = /^(?:custom:[1-9][0-9]{0,19}|unicode:[0-9a-f]+(?:-[0-9a-f]+)*)$/
const pictogram = /\p{Extended_Pictographic}|\p{Regional_Indicator}{2}|[0-9*#]\uFE0F?\u20E3/u
const pictogramChars = /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|\p{Emoji_Modifier}|[0-9*#\u200d\u20e3\ufe0e\ufe0f]|[\u{E0020}-\u{E007F}])+$/u

function unicodeReaction(api: string): ReactionReference | null {
  if (api.length > 32 || !pictogram.test(api) || !pictogramChars.test(api) || [...segmenter.segment(api)].length !== 1) return null
  const key = [...api.replace(/[\ufe0e\ufe0f]/g, '')].map(char => (char.codePointAt(0) ?? 0).toString(16)).join('-')
  return { key: 'unicode:' + key, api }
}

export function reactionReference(value: string): ReactionReference | null {
  const input = value.trim()
  if (!input || input.length > 160) return null
  const custom = /^(?:<a?:([a-zA-Z0-9_]{2,32}):([1-9][0-9]{0,19})>|([a-zA-Z0-9_]{2,32}):([1-9][0-9]{0,19}))$/.exec(input)
  if (custom) {
    const id = custom[2] ?? custom[4]
    if (!isSnowflake(id)) return null
    return { key: 'custom:' + id, api: (custom[1] ?? custom[3]) + ':' + id }
  }
  if (!/^U\+[0-9A-Fa-f]{1,6}(?:\s+U\+[0-9A-Fa-f]{1,6})*$/.test(input)) return unicodeReaction(input)

  const codePoints = input.split(/\s+/).map(part => Number.parseInt(part.slice(2), 16))
  return codePoints.some(point => point > 0x10ffff || (point >= 0xd800 && point <= 0xdfff))
    ? null : unicodeReaction(String.fromCodePoint(...codePoints))
}

export function reactionLabel(key: string) {
  const reference = key.slice(key.indexOf(':') + 1)
  return key.startsWith('custom:') ? 'Custom reaction ' + reference : reference.split('-').map(part => 'U+' + part.toUpperCase()).join(' ')
}

export function parseReactionRoleChange(value: unknown, guildId?: string): ReactionRoleChange | null {
  if (!isRecord(value) || !isSnowflake(value.channelId)) return null
  if (value.action === 'remove' && isSnowflake(value.messageId) && typeof value.key === 'string'
    && value.key.length <= 160 && validKey.test(value.key)) {
    return { action: value.action, channelId: value.channelId, messageId: value.messageId, key: value.key }
  }
  if (value.action !== 'add' || typeof value.message !== 'string' || typeof value.reaction !== 'string'
    || !isSnowflake(value.roleId) || value.roleId === guildId) return null

  const target = /^https:\/\/(?:discord\.com|canary\.discord\.com|ptb\.discord\.com)\/channels\/([1-9][0-9]{0,19})\/([1-9][0-9]{0,19})\/([1-9][0-9]{0,19})$/.exec(value.message.trim())
  if (target && (target[2] !== value.channelId || (guildId !== undefined && target[1] !== guildId))) return null
  const messageId = target ? target[3] : value.message.trim()
  const reaction = reactionReference(value.reaction)
  return isSnowflake(messageId) && reaction ? { action: value.action, channelId: value.channelId, messageId, roleId: value.roleId, reaction } : null
}

export function parseReactionRoleEvent(value: unknown): ReactionRoleEvent | null {
  if (!isRecord(value) || !isSnowflake(value.guildId) || !isSnowflake(value.channelId) || !isSnowflake(value.messageId) || !isSnowflake(value.userId)
    || (value.action !== 'add' && value.action !== 'remove') || !isRecord(value.emoji)) return null
  const key = isSnowflake(value.emoji.id) ? 'custom:' + value.emoji.id
    : value.emoji.id === null && typeof value.emoji.name === 'string' ? unicodeReaction(value.emoji.name)?.key : undefined
  return key ? { guildId: value.guildId, channelId: value.channelId, messageId: value.messageId, userId: value.userId, action: value.action, key } : null
}
