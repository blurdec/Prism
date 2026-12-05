import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { isSnowflake } from '@/types/discord'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'

const manage = (1n << 3n) | (1n << 28n)
const ordinary = [6, 10, 11, 14, 15, 16, 18, 20, 21, 25, 31, 35, 36, 37, 38, 46]
  .reduce((value, bit) => value | (1n << BigInt(bit)), 0n)
const prefix = 'prism:role:'
type RoleAction = 'add' | 'remove'
type Role = { id: string; name: string; position: number; permissions: bigint; managed: boolean }

function bits(value: unknown) {
  return typeof value === 'string' && /^\d{1,30}$/.test(value) ? BigInt(value) : null
}

function parseRole(value: unknown): Role | null {
  if (!isRecord(value) || !isSnowflake(value.id) || typeof value.name !== 'string'
    || typeof value.managed !== 'boolean' || typeof value.position !== 'number' || !Number.isSafeInteger(value.position)) return null
  const permissions = bits(value.permissions)
  return permissions === null ? null : { id: value.id, name: value.name, position: value.position, permissions, managed: value.managed }
}

function outranks(first: Role, second: Role) {
  return first.id !== second.id && (first.position > second.position
    || (first.position === second.position && BigInt(first.id) < BigInt(second.id)))
}

function memberRoles(member: unknown, roles: Role[]) {
  if (!isRecord(member) || !Array.isArray(member.roles)) return null
  const ids = new Set(member.roles)
  return roles.filter(role => ids.has(role.id))
}

async function data(config: DiscordBotConfig, path: string): Promise<unknown> {
  const response = await discordFetch(config, path)
  if (response.ok) return response.json()
  await response.body?.cancel().catch(() => {})
  return null
}

export async function eligibleButtonRoles(config: DiscordBotConfig, guildId: string, actorId?: string) {
  const path = `/guilds/${guildId}`
  const [guild, rawRoles, channels, bot, actor] = await Promise.all([
    data(config, path), data(config, path + '/roles'), data(config, path + '/channels'),
    data(config, `${path}/members/${config.discordBotId}`),
    actorId ? data(config, `${path}/members/${actorId}`) : null,
  ])
  if (!isRecord(guild) || !isSnowflake(guild.owner_id) || !Array.isArray(rawRoles) || !Array.isArray(channels)) return null
  const parsed = rawRoles.map(parseRole)
  if (parsed.some(role => role === null)) return null
  const roles = parsed.filter((role): role is Role => role !== null)
  const everyone = roles.find(role => role.id === guildId)
  const botRoles = memberRoles(bot, roles)
  const actorRoles = actorId ? memberRoles(actor, roles) : null
  if (!everyone || !botRoles || (actorId && !actorRoles)) return null
  const canManage = (held: Role[]) => [everyone, ...held].some(role => (role.permissions & manage) !== 0n)
  const owner = actorId === guild.owner_id
  if (!canManage(botRoles) || (actorRoles && !owner && !canManage(actorRoles))) return []

  const unsafe = new Set<string>()
  for (const channel of channels) {
    if (!isRecord(channel) || !Array.isArray(channel.permission_overwrites)) return null
    for (const overwrite of channel.permission_overwrites) {
      if (!isRecord(overwrite) || overwrite.type !== 0 || !isSnowflake(overwrite.id)) continue
      const allow = bits(overwrite.allow)
      // Roles used to restrict members must never be removable by a self-service panel.
      if (allow === null || bits(overwrite.deny) !== 0n || (allow & ~ordinary) !== 0n) unsafe.add(overwrite.id)
    }
  }
  return roles.filter(role => role.id !== guildId && !role.managed && !unsafe.has(role.id)
    && (role.permissions & ~ordinary) === 0n && botRoles.some(botRole => outranks(botRole, role))
    && (!actorRoles || owner || actorRoles.some(actorRole => outranks(actorRole, role))))
    .sort((a, b) => b.position - a.position).map(({ id, name }) => ({ id, name }))
}

function signature(core: string, secret: string) {
  return createHmac('sha256', Buffer.from(secret, 'hex')).update('prism-button-role-v1\0' + core).digest('base64url').slice(0, 22)
}

export function signRoleButton(guildId: string, roleId: string, action: RoleAction, secret: string) {
  const core = `${guildId}:${roleId}:${action}`
  return prefix + core + ':' + signature(core, secret)
}

export type RolePanelKind = 'roles' | 'verification'

export function rolePanelComponents(guildId: string, roleId: string, kind: RolePanelKind, secret: string) {
  const buttons = [{ type: 2, style: 1, label: kind === 'verification' ? 'Accept rules' : 'Get role',
    custom_id: signRoleButton(guildId, roleId, 'add', secret) }]
  if (kind === 'roles') buttons.push({ type: 2, style: 2, label: 'Remove role',
    custom_id: signRoleButton(guildId, roleId, 'remove', secret) })
  return [{ type: 1, components: buttons }]
}

export function verifyRoleButton(customId: string, guildId: string, secret: string) {
  const [, , boundGuild, roleId, action, tag, extra] = customId.split(':')
  if (!customId.startsWith(prefix) || boundGuild !== guildId || !isSnowflake(roleId)
    || (action !== 'add' && action !== 'remove') || !tag || !/^[\w-]{22}$/.test(tag) || extra !== undefined) return null
  const expected = signature(`${guildId}:${roleId}:${action}`, secret)
  return timingSafeEqual(Buffer.from(tag), Buffer.from(expected)) ? { roleId, action } : null
}

export async function changeButtonRole(config: DiscordBotConfig, secret: string, input: { customId: string; guildId: string; userId: string }) {
  const { customId, guildId, userId } = input
  const button = verifyRoleButton(customId, guildId, secret)
  if (!button) return 'unavailable'
  const eligible = await eligibleButtonRoles(config, guildId)
  if (!eligible?.some(role => role.id === button.roleId)) return 'unavailable'
  const response = await discordFetch(config, `/guilds/${guildId}/members/${userId}/roles/${button.roleId}`, {
    method: button.action === 'add' ? 'PUT' : 'DELETE',
    headers: { 'X-Audit-Log-Reason': encodeURIComponent('Prism button role: member ' + (button.action === 'add' ? 'took' : 'removed') + ' the role') },
  })
  await response.body?.cancel().catch(() => {})
  return response.ok ? button.action === 'add' ? 'added' : 'removed' : 'unavailable'
}
