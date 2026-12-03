import { isRecord } from '../notifications/template'
import { isSnowflake } from '../../types/discord'

// Shared Discord role-hierarchy rules. Used by Discord resource changes, the
// Setup & permissions audit, and the Overview summary so each applies the same checks.
export const administrator = 1n << 3n
export const allPermissions = (1n << 64n) - 1n

export type HierarchyRole = {
  id: string
  name: string
  position: number
  managed: boolean
  permissions: bigint
  botId: string | null
}

export function permissionBitsFrom(value: unknown) {
  return typeof value === 'string' && /^\d{1,20}$/.test(value) ? BigInt(value) : 0n
}

export function roleList(roles: unknown[]): HierarchyRole[] {
  return roles.flatMap(role => isRecord(role) && isSnowflake(role.id) && typeof role.name === 'string'
    && typeof role.position === 'number' && typeof role.managed === 'boolean'
    ? [{
      id: role.id, name: role.name, position: role.position, managed: role.managed, permissions: permissionBitsFrom(role.permissions),
      botId: isRecord(role.tags) && isSnowflake(role.tags.bot_id) ? role.tags.bot_id : null,
    }] : [])
}

export function roleAbove(higher: HierarchyRole | undefined, lower: HierarchyRole | undefined) {
  return !!higher && (!lower || higher.position > lower.position ||
    (higher.position === lower.position && BigInt(higher.id) < BigInt(lower.id)))
}

export function highestRole(roles: HierarchyRole[], ids: unknown[]) {
  return roles.reduce<HierarchyRole | undefined>((best, role) => ids.includes(role.id) && roleAbove(role, best) ? role : best, undefined)
}

export function memberGuildPermissions(roles: HierarchyRole[], member: string, owner: unknown, guildId: string, memberRoles: unknown[]) {
  const mask = roles.reduce((value, role) => role.id === guildId || memberRoles.includes(role.id) ? value | role.permissions : value, 0n)
  return member === owner || (mask & administrator) !== 0n ? allPermissions : mask
}
