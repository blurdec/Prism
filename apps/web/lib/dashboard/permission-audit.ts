import { permissionBits } from '../discord/permissions'
import { highestRole, memberGuildPermissions, roleAbove, roleList } from './role-hierarchy'

export const adminRoleLimit = 3

// Guild-level permissions Prism's dashboard modules depend on.
export const requiredBotPermissions = [
  ['VIEW_CHANNEL', 'View Channels'],
  ['SEND_MESSAGES', 'Send Messages'],
  ['EMBED_LINKS', 'Embed Links'],
  ['MANAGE_ROLES', 'Manage Roles'],
  ['MANAGE_GUILD', 'Manage Server'],
] as const satisfies readonly (readonly [keyof typeof permissionBits, string])[]

const dangerous = [
  ['ADMINISTRATOR', 'Administrator'],
  ['MANAGE_GUILD', 'Manage Server'],
  ['MANAGE_ROLES', 'Manage Roles'],
  ['MANAGE_WEBHOOKS', 'Manage Webhooks'],
  ['BAN_MEMBERS', 'Ban Members'],
] as const satisfies readonly (readonly [keyof typeof permissionBits, string])[]

export type PermissionIssue =
  | { kind: 'missing-permission'; permissions: string[] }
  | { kind: 'role-below'; roles: string[] }
  | { kind: 'admin-roles'; count: number; roles: string[] }
  | { kind: 'dangerous-bot-role'; role: string; permissions: string[] }

export type PermissionContext = { ownerId: unknown; roles: unknown[]; botRoles: unknown[] }

function names(mask: bigint, list: readonly (readonly [keyof typeof permissionBits, string])[]) {
  return list.filter(([key]) => (mask & permissionBits[key]) !== 0n).map(([, label]) => label)
}

/** Permission and role-hierarchy findings for one guild, from the same rules the resource editor enforces. */
export function auditPermissions(context: PermissionContext, guildId: string, botId: string): PermissionIssue[] {
  const roles = roleList(context.roles)
  const issues: PermissionIssue[] = []
  const botMask = memberGuildPermissions(roles, botId, context.ownerId, guildId, context.botRoles)
  const required = requiredBotPermissions.reduce((mask, [key]) => mask | permissionBits[key], 0n)
  const missing = names(required & ~botMask, requiredBotPermissions)
  if (missing.length) issues.push({ kind: 'missing-permission', permissions: missing })

  const botTop = highestRole(roles, context.botRoles)
  const risky = dangerous.reduce((mask, [key]) => mask | permissionBits[key], 0n)
  const assignable = roles.filter(role => role.id !== guildId && !role.managed && (role.permissions & risky) === 0n)
  const unreachable = assignable.filter(role => !roleAbove(botTop, role)).sort((a, b) => b.position - a.position)
  if (unreachable.length) issues.push({ kind: 'role-below', roles: unreachable.map(role => role.name) })

  const admins = roles.filter(role => role.id !== guildId && !role.managed && (role.permissions & permissionBits.ADMINISTRATOR) !== 0n)
  if (admins.length > adminRoleLimit) issues.push({ kind: 'admin-roles', count: admins.length, roles: admins.map(role => role.name) })

  for (const role of roles) {
    if (!role.botId || role.botId === botId || context.botRoles.includes(role.id)) continue
    const granted = names(role.permissions, dangerous)
    if (granted.length) issues.push({ kind: 'dangerous-bot-role', role: role.name, permissions: granted })
  }
  return issues
}
