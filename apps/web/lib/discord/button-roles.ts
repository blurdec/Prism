import 'server-only'
import { createHmac, timingSafeEqual } from 'node:crypto'
import { isSnowflake } from '@/types/discord'
import { discordFetch, discordRead, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { verifyWhyId } from './verify'

const manage = (1n << 3n) | (1n << 28n)
const ordinary = [6, 10, 11, 14, 15, 16, 18, 20, 21, 25, 31, 35, 36, 37, 38, 46]
  .reduce((value, bit) => value | (1n << BigInt(bit)), 0n)
const prefix = 'prism:role:'
type RoleAction = 'add' | 'remove' | 'verify'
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

// 403/404 read as null (Prism is missing or lacks access); 429, 5xx and timeouts throw so callers can report them.
const data = discordRead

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

export function rolePanelComponents(guildId: string, roleId: string, kind: RolePanelKind, secret: string, options: { why?: boolean } = {}) {
  // Verification buttons are signed with 'verify' so Prism can answer with the server's own success message.
  const buttons = [{ type: 2, style: kind === 'verification' ? 3 : 1, label: kind === 'verification' ? '✅ ยืนยันตัวตน · Verify' : 'Get role',
    custom_id: signRoleButton(guildId, roleId, kind === 'verification' ? 'verify' : 'add', secret) }]
  if (kind === 'verification' && options.why) buttons.push({ type: 2, style: 2, label: '❔ ทำไมต้องยืนยัน?', custom_id: verifyWhyId })
  if (kind === 'roles') buttons.push({ type: 2, style: 2, label: 'Remove role',
    custom_id: signRoleButton(guildId, roleId, 'remove', secret) })
  return [{ type: 1, components: buttons }]
}

export function verifyRoleButton(customId: string, guildId: string, secret: string) {
  const [, , boundGuild, roleId, action, tag, extra] = customId.split(':')
  if (!customId.startsWith(prefix) || boundGuild !== guildId || !isSnowflake(roleId)
    || (action !== 'add' && action !== 'remove' && action !== 'verify') || !tag || !/^[\w-]{22}$/.test(tag) || extra !== undefined) return null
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
    method: button.action === 'remove' ? 'DELETE' : 'PUT',
    headers: { 'X-Audit-Log-Reason': encodeURIComponent(button.action === 'verify' ? 'Prism verification' : 'Prism button role: member ' + (button.action === 'add' ? 'took' : 'removed') + ' the role') },
  })
  await response.body?.cancel().catch(() => {})
  return response.ok ? button.action === 'verify' ? 'verified' : button.action === 'add' ? 'added' : 'removed' : 'unavailable'
}

// Role menus: one Discord dropdown with up to 25 roles. The custom_id is signed over the guild, the mode and the exact
// sorted role list, so a menu can only ever change the roles it was published with.
const menuPrefix = 'prism:menu:'
export const roleMenuLimit = 25

function menuSignature(guildId: string, multi: boolean, roleIds: string[], secret: string) {
  return signature(`menu:${guildId}:${multi ? 'm' : 's'}:${[...roleIds].sort().join(',')}`, secret)
}

export function roleMenuComponents(guildId: string, roles: { id: string; name: string }[], multi: boolean, secret: string) {
  const customId = `${menuPrefix}${guildId}:${multi ? 'm' : 's'}:${menuSignature(guildId, multi, roles.map(role => role.id), secret)}`
  return [{ type: 1, components: [{
    type: 3, custom_id: customId, placeholder: multi ? 'Choose your roles' : 'Choose a role', min_values: 0, max_values: multi ? roles.length : 1,
    options: roles.map(role => ({ label: role.name.slice(0, 100), value: role.id })),
  }] }]
}

/** Reads the menu's role list from the message Discord sent with the interaction and checks it against the signature. */
export function verifyRoleMenu(customId: string, guildId: string, message: unknown, secret: string) {
  const [, , boundGuild, mode, tag, extra] = customId.split(':')
  if (!customId.startsWith(menuPrefix) || boundGuild !== guildId || (mode !== 'm' && mode !== 's') || !tag || !/^[\w-]{22}$/.test(tag) || extra !== undefined) return null
  const rows = isRecord(message) && Array.isArray(message.components) ? message.components : []
  const select = rows.flatMap(row => isRecord(row) && Array.isArray(row.components) ? row.components : [])
    .find(component => isRecord(component) && component.custom_id === customId)
  const roleIds = isRecord(select) && Array.isArray(select.options)
    ? select.options.map(option => isRecord(option) ? option.value : null) : []
  if (!roleIds.length || roleIds.length > roleMenuLimit || !roleIds.every(isSnowflake) || new Set(roleIds).size !== roleIds.length) return null
  const expected = menuSignature(guildId, mode === 'm', roleIds as string[], secret)
  return timingSafeEqual(Buffer.from(tag), Buffer.from(expected)) ? { roleIds: roleIds as string[], multi: mode === 'm' } : null
}

export type MenuResult = { added: string[]; removed: string[]; failed: number } | 'unavailable'

export async function changeMenuRoles(config: DiscordBotConfig, secret: string,
  input: { customId: string; guildId: string; userId: string; message: unknown; held: string[]; selected: string[] }): Promise<MenuResult> {
  const menu = verifyRoleMenu(input.customId, input.guildId, input.message, secret)
  if (!menu || !input.selected.every(id => menu.roleIds.includes(id)) || (!menu.multi && input.selected.length > 1)) return 'unavailable'
  const eligible = new Set((await eligibleButtonRoles(config, input.guildId))?.map(role => role.id) ?? [])
  const held = new Set(input.held)
  const add = input.selected.filter(id => !held.has(id) && eligible.has(id))
  const remove = menu.roleIds.filter(id => held.has(id) && !input.selected.includes(id) && eligible.has(id))
  const result = { added: [] as string[], removed: [] as string[], failed: 0 }
  // One request at a time keeps Prism inside Discord's per-route rate limit for member role changes.
  for (const [roleId, method] of [...add.map(id => [id, 'PUT'] as const), ...remove.map(id => [id, 'DELETE'] as const)]) {
    const response = await discordFetch(config, `/guilds/${input.guildId}/members/${input.userId}/roles/${roleId}`, {
      method, headers: { 'X-Audit-Log-Reason': encodeURIComponent('Prism role menu: member ' + (method === 'PUT' ? 'chose' : 'cleared') + ' the role') },
    }).catch(() => null)
    await response?.body?.cancel().catch(() => {})
    if (response?.ok) (method === 'PUT' ? result.added : result.removed).push(roleId)
    else result.failed++
  }
  return result
}
