import { isRecord } from '../notifications/template'
import { isSnowflake } from '../../types/discord'

export const permissionBits = {
  KICK_MEMBERS: 1n << 1n,
  ADMINISTRATOR: 1n << 3n,
  BAN_MEMBERS: 1n << 2n,
  MANAGE_CHANNELS: 1n << 4n,
  MANAGE_GUILD: 1n << 5n,
  ADD_REACTIONS: 1n << 6n,
  VIEW_AUDIT_LOG: 1n << 7n,
  VIEW_CHANNEL: 1n << 10n,
  SEND_MESSAGES: 1n << 11n,
  MANAGE_MESSAGES: 1n << 13n,
  EMBED_LINKS: 1n << 14n,
  ATTACH_FILES: 1n << 15n,
  READ_MESSAGE_HISTORY: 1n << 16n,
  CONNECT: 1n << 20n,
  SPEAK: 1n << 21n,
  MOVE_MEMBERS: 1n << 24n,
  USE_VAD: 1n << 25n,
  CHANGE_NICKNAME: 1n << 26n,
  MANAGE_ROLES: 1n << 28n,
  MANAGE_WEBHOOKS: 1n << 29n,
  USE_APPLICATION_COMMANDS: 1n << 31n,
  SEND_MESSAGES_IN_THREADS: 1n << 38n,
  MANAGE_EVENTS: 1n << 33n,
  MODERATE_MEMBERS: 1n << 40n,
  CREATE_EVENTS: 1n << 44n,
  SET_VOICE_CHANNEL_STATUS: 1n << 48n,
  SEND_POLLS: 1n << 49n,
} as const

export type Permission = keyof typeof permissionBits

export function bitfield(permissions: readonly Permission[]) {
  return permissions.reduce((value, permission) => value | permissionBits[permission], 0n).toString()
}

export function permissionValue(value: unknown) {
  return typeof value === 'string' && /^\d{1,40}$/.test(value) ? BigInt(value) : 0n
}

export function channelPermissions(guildId: string, memberId: string, memberRoles: unknown[], roles: unknown[], overwrites: unknown[]) {
  const groups = new Set(memberRoles.filter(isSnowflake))
  const allRoles = roles.filter(isRecord)
  let permissions = allRoles.reduce((combined, role) =>
    role.id === guildId || (isSnowflake(role.id) && groups.has(role.id)) ? combined | permissionValue(role.permissions) : combined, 0n)

  if ((permissions & permissionBits.ADMINISTRATOR) !== 0n) return (1n << 64n) - 1n

  const overrides = overwrites.filter(isRecord)
  const everyone = overrides.find(override => override.type === 0 && override.id === guildId)
  if (everyone) permissions = (permissions & ~permissionValue(everyone.deny)) | permissionValue(everyone.allow)

  let denied = 0n
  let allowed = 0n
  for (const override of overrides) {
    if (override.type !== 0 || !isSnowflake(override.id) || !groups.has(override.id)) continue
    denied |= permissionValue(override.deny)
    allowed |= permissionValue(override.allow)
  }
  permissions = (permissions & ~denied) | allowed

  const member = overrides.find(override => override.type === 1 && override.id === memberId)
  return member ? (permissions & ~permissionValue(member.deny)) | permissionValue(member.allow) : permissions
}

