import 'server-only'
import { channelPermissions, discordFetch, discordRead, readChannelPermissionContext, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { allPermissions, highestRole, memberGuildPermissions, permissionBitsFrom, roleAbove, roleList } from './role-hierarchy'
import { permissionBits as permissions } from '@/lib/discord/permissions'
import { reserveChannelRename } from './channel-cooldown'
import { rolePermissionOptions, type ResourceChange } from './resource-changes'

const editable = rolePermissionOptions.reduce((mask, option) => mask | (1n << BigInt(option[0])), 0n)
const all = allPermissions
const bits = permissionBitsFrom
const above = roleAbove
const highest = highestRole
const guildPermissions = memberGuildPermissions


export class ResourceError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function requireBits(value: bigint, required: bigint, message: string) {
  if ((value & required) !== required) throw new ResourceError(403, message)
}

function auditReason(via: string, actorId: string, reason: string) {
  let header = encodeURIComponent(`${via} by Discord user ${actorId}${reason ? ': ' : ''}`)
  // Keep whole code points within Discord's URL-encoded header limit. Prism keeps the full reason in the case.
  for (const character of reason) {
    const encoded = encodeURIComponent(character)
    if (header.length + encoded.length > 512) break
    header += encoded
  }
  return header
}

async function write(config: DiscordBotConfig, path: string, actorId: string, method: string, data?: unknown, reason = '', via = 'Prism Dashboard') {
  const response = await discordFetch(config, path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': auditReason(via, actorId, reason) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  })
  // Keep Discord's reply on success: for creates and renames it holds the name Discord actually saved.
  if (response.ok) return response.status === 204 ? null : await response.json().catch(() => null) as unknown
  await response.body?.cancel().catch(() => {})
  if (response.status === 429) throw new ResourceError(429, 'Discord is limiting requests. Refresh before retrying.')
  if (response.status === 403 || response.status === 404) throw new ResourceError(response.status, 'Discord denied the operation or the resource was removed.')
  if (response.status === 400) throw new ResourceError(409, 'Discord rejected the change. Check the resource and try again.')
  throw new ResourceError(502, 'Discord could not confirm the change. Refresh before retrying.')
}

/**
 * Applies a dashboard or slash-command change in Discord. Returns the name Discord saved for creates, renames and
 * edits (Discord may lowercase or replace characters), so the caller can confirm what was stored.
 */
export async function changeDiscordResource(config: DiscordBotConfig, guildId: string, actorId: string, change: ResourceChange,
  options: { immunityRoleIds?: string[]; via?: string } = {}): Promise<{ name?: string }> {
  const saved = await applyResourceChange(config, guildId, actorId, change, options)
  return isRecord(saved) && typeof saved.name === 'string' && 'name' in change ? { name: saved.name } : {}
}

async function applyResourceChange(config: DiscordBotConfig, guildId: string, actorId: string, change: ResourceChange,
  options: { immunityRoleIds?: string[]; via?: string }): Promise<unknown> {
  const context = await readChannelPermissionContext(config, guildId, actorId, change.kind === 'channel-override')
  if (!context) throw new ResourceError(403, 'Prism or your account cannot access this server.')
  const roles = roleList(context.roles)
  if (!roles.some(role => role.id === guildId)) throw new ResourceError(502, 'Discord did not return the server role hierarchy.')
  const viewerBits = guildPermissions(roles, actorId, context.ownerId, guildId, context.viewerRoles)
  const botBits = guildPermissions(roles, config.discordBotId, context.ownerId, guildId, context.botRoles)
  const actorTop = highest(roles, context.viewerRoles)
  const botTop = highest(roles, context.botRoles)
  const owner = actorId === context.ownerId
  const guild = `/guilds/${guildId}`

  if (change.kind === 'moderation') {
    const required = { kick: permissions.KICK_MEMBERS, ban: permissions.BAN_MEMBERS, unban: permissions.BAN_MEMBERS, timeout: permissions.MODERATE_MEMBERS }[change.action]
    requireBits(viewerBits & botBits, required, 'Your account and Prism both need the relevant moderation permission.')
    const banPath = guild + '/bans/' + change.userId
    // Banned users are outside the guild and have no member role hierarchy to compare.
    if (change.action === 'unban') {
      try {
        return await write(config, banPath, actorId, 'DELETE', undefined, change.reason, options.via)
      } catch (error) {
        if (error instanceof ResourceError && error.status === 404) throw new ResourceError(404, 'This user is not banned from the server.')
        throw error
      }
    }
    if (change.userId === context.ownerId || change.userId === config.discordBotId || change.userId === actorId) {
      throw new ResourceError(403, 'Choose another member below both your highest role and Prism’s highest role.')
    }
    const memberPath = guild + '/members/' + change.userId
    const member = await discordRead(config, memberPath)
    if (!isRecord(member) || !Array.isArray(member.roles)) {
      // Someone who already left has no roles to compare, and Discord bans by user ID, so a ban still goes through.
      // Kick and timeout need a member.
      if (change.action === 'ban') return write(config, banPath, actorId, 'PUT', { delete_message_seconds: 0 }, change.reason, options.via)
      throw new ResourceError(404, 'That member is not in this server.')
    }
    if ((!owner && !above(actorTop, highest(roles, member.roles))) || !above(botTop, highest(roles, member.roles))) {
      throw new ResourceError(403, 'Choose another member below both your highest role and Prism’s highest role.')
    }
    if (member.roles.some(role => typeof role === 'string' && options.immunityRoleIds?.includes(role))) {
      throw new ResourceError(403, 'This member has a protected role. Remove it from Protected roles first if the action is intended.')
    }
    if (change.action === 'kick') return write(config, memberPath, actorId, 'DELETE', undefined, change.reason, options.via)
    if (change.action === 'ban') return write(config, banPath, actorId, 'PUT', { delete_message_seconds: 0 }, change.reason, options.via)
    if (guildPermissions(roles, change.userId, context.ownerId, guildId, member.roles) === all) {
      throw new ResourceError(403, 'Discord does not allow timeouts for administrators.')
    }
    return write(config, memberPath, actorId, 'PATCH', {
      communication_disabled_until: change.minutes === 0 ? null : new Date(Date.now() + change.minutes * 60_000).toISOString(),
    }, change.reason, options.via)
  }

  if (change.kind.startsWith('role-')) {
    requireBits(viewerBits & botBits, permissions.MANAGE_ROLES, 'Your account and Prism both need Manage Roles.')
  }

  if (change.kind === 'role-create') {
    const mask = change.permissions.reduce((value, bit) => value | (1n << BigInt(bit)), 0n)
    requireBits(viewerBits & botBits, mask, 'Your account and Prism must already have every permission you grant.')
    return write(config, guild + '/roles', actorId, 'POST', {
      name: change.name, colors: { primary_color: Number.parseInt(change.color.slice(1), 16) }, permissions: mask.toString(),
    })
  }

  if (change.kind === 'role-edit' || change.kind === 'role-position' || change.kind === 'role-member' || change.kind === 'role-delete') {
    const role = roles.find(item => item.id === change.id)
    if (!role || role.id === guildId || role.managed || (!owner && !above(actorTop, role)) || !above(botTop, role)) {
      throw new ResourceError(403, 'Choose a non-managed role below both your highest role and Prism’s highest role.')
    }
    requireBits(viewerBits & botBits, role.permissions, 'Your account and Prism must already have the permissions on this role.')
    const rolePath = guild + '/roles/' + role.id
    if (change.kind === 'role-edit') {
      const mask = change.permissions === null ? role.permissions : (role.permissions & ~editable) |
        change.permissions.reduce((value, bit) => value | (1n << BigInt(bit)), 0n)
      requireBits(viewerBits & botBits, mask, 'Your account and Prism must already have every permission you grant.')
      return write(config, rolePath, actorId, 'PATCH', {
        name: change.name, colors: { primary_color: Number.parseInt(change.color.slice(1), 16) }, permissions: mask.toString(),
      })
    }
    if (change.kind === 'role-position') {
      if (change.position === 0 || !botTop || change.position >= botTop.position || (!owner && (!actorTop || change.position >= actorTop.position))) {
        throw new ResourceError(403, 'Choose a position below both your top role and Prism’s top role.')
      }
      return write(config, guild + '/roles', actorId, 'PATCH', [{ id: role.id, position: change.position }])
    }
    if (change.kind === 'role-delete') {
      if (change.confirm !== role.name) throw new ResourceError(409, 'Enter the current role name to confirm deletion.')
      return write(config, rolePath, actorId, 'DELETE')
    }
    const member = await discordRead(config, guild + '/members/' + change.userId)
    if (!isRecord(member) || !Array.isArray(member.roles) || change.userId === context.ownerId || change.userId === config.discordBotId
      || change.userId === actorId || (!owner && !above(actorTop, highest(roles, member.roles))) || !above(botTop, highest(roles, member.roles))) {
      throw new ResourceError(403, 'Choose another member below both your highest role and Prism’s highest role.')
    }
    return write(config, guild + '/members/' + change.userId + '/roles/' + role.id, actorId, change.grant ? 'PUT' : 'DELETE')
  }

  async function channelFor(id: string, required: bigint) {
    const row = await discordRead(config, '/channels/' + id, { fresh: change.kind === 'channel-override' })
    if (!isRecord(row) || row.guild_id !== guildId || row.id !== id || !Array.isArray(row.permission_overwrites)) {
      throw new ResourceError(404, 'This channel is unavailable in the selected server.')
    }
    const viewer = owner ? all : channelPermissions(guildId, actorId, context!.viewerRoles, context!.roles, row.permission_overwrites)
    const bot = channelPermissions(guildId, config.discordBotId, context!.botRoles, context!.roles, row.permission_overwrites)
    requireBits(viewer & bot, required | permissions.VIEW_CHANNEL, 'Your account and Prism need access and the appropriate channel permissions.')
    return row
  }

  const manage = permissions.MANAGE_CHANNELS
  if (change.kind === 'channel-create' || change.kind === 'channel-edit') {
    if (change.parentId) {
      const category = await channelFor(change.parentId, manage)
      if (category.type !== 4) throw new ResourceError(400, 'Choose a valid category.')
    }
  }
  if (change.kind === 'channel-create') {
    requireBits(viewerBits & botBits, manage, 'Your account and Prism both need Manage Channels.')
    return write(config, guild + '/channels', actorId, 'POST', { name: change.name, type: change.type, parent_id: change.parentId })
  }
  if (change.kind !== 'channel-edit' && change.kind !== 'channel-rename' && change.kind !== 'channel-position' && change.kind !== 'channel-override' && change.kind !== 'channel-lock' && change.kind !== 'channel-delete') return

  let required = manage
  if (change.kind === 'channel-override' || change.kind === 'channel-lock') required |= permissions.MANAGE_ROLES
  if (change.kind === 'channel-override') required |= 1n << BigInt(change.bit)
  const target = await channelFor(change.id, required)
  const path = '/channels/' + change.id
  if (change.kind === 'channel-delete') {
    if (change.confirm !== target.name) throw new ResourceError(409, 'Enter the current channel name to confirm deletion.')
    return write(config, path, actorId, 'DELETE')
  }
  if (change.kind === 'channel-rename') {
    if (target.name === change.name) return
    const reserved = await reserveChannelRename(change.id).catch(() => null)
    if (reserved === null) throw new ResourceError(503, 'The channel rename cooldown could not be checked.')
    if (!reserved) throw new ResourceError(429, 'Wait 10 minutes between rename requests for this channel.')
    return write(config, path, actorId, 'PATCH', { name: change.name })
  }
  if (change.kind === 'channel-position') return write(config, guild + '/channels', actorId, 'PATCH', [{ id: change.id, position: change.position }])
  if (change.kind === 'channel-override') {
    const role = roles.find(item => item.id === change.roleId)
    if (!role || role.managed || (!owner && !above(actorTop, role)) || !above(botTop, role)) {
      throw new ResourceError(403, 'Choose an unmanaged role below both your role and Prism.')
    }
    if (![0, 2, 5].includes(Number(target.type)) || !Array.isArray(target.permission_overwrites)) throw new ResourceError(400, 'Choose a text, announcement or voice channel.')
    const bit = 1n << BigInt(change.bit)
    requireBits(viewerBits & botBits, bit | permissions.MANAGE_ROLES, 'Both accounts need Manage Roles and the selected permission.')
    const entry = target.permission_overwrites.find(item => isRecord(item) && item.type === 0 && item.id === role.id)
    if (entry && (![entry.allow, entry.deny].every(value => typeof value === 'string' && /^\d{1,20}$/.test(value)))) throw new ResourceError(502, 'Invalid channel permissions.')
    const allow = bits(entry?.allow)
    const deny = bits(entry?.deny)
    const previous = allow & bit ? 'allow' : deny & bit ? 'deny' : 'inherit'
    if (previous !== change.previous) throw new ResourceError(409, 'This permission changed. Refresh the directory and try again.')
    if (previous === change.mode) return
    const nextAllow = change.mode === 'allow' ? allow | bit : allow & ~bit
    const nextDeny = change.mode === 'deny' ? deny | bit : deny & ~bit
    const endpoint = path + '/permissions/' + role.id
    if (!nextAllow && !nextDeny) return write(config, endpoint, actorId, 'DELETE')
    return write(config, endpoint, actorId, 'PUT', { type: 0, allow: String(nextAllow), deny: String(nextDeny) })
  }
  if (change.kind === 'channel-lock') {
    if (target.type !== 0 && target.type !== 5) throw new ResourceError(400, 'Choose a text or announcement channel.')
    if (!Array.isArray(target.permission_overwrites)) throw new ResourceError(502, 'Discord did not return channel permissions.')
    const overwrite = target.permission_overwrites.find(item => isRecord(item) && item.id === guildId && item.type === 0)
    if (!change.locked && !overwrite) return
    const currentAllow = isRecord(overwrite) ? bits(overwrite.allow) : 0n
    if (change.locked && (currentAllow & permissions.SEND_MESSAGES) !== 0n) {
      throw new ResourceError(409, 'This channel explicitly allows sending for @everyone. Review that override in Discord before locking.')
    }
    const allow = currentAllow
    const currentDeny = isRecord(overwrite) ? bits(overwrite.deny) : 0n
    const deny = change.locked ? currentDeny | permissions.SEND_MESSAGES : currentDeny & ~permissions.SEND_MESSAGES
    return write(config, path + '/permissions/' + guildId, actorId, 'PUT', { type: 0, allow: allow.toString(), deny: deny.toString() })
  }
  if (target.type === 4 && change.parentId !== null) throw new ResourceError(400, 'A category cannot be moved inside another category.')
  if (change.slowmode !== null && target.type !== 0) throw new ResourceError(400, 'Slowmode can only be changed on text channels here.')
  return write(config, path, actorId, 'PATCH', {
    parent_id: change.parentId,
    ...(change.slowmode !== null && { rate_limit_per_user: change.slowmode }),
  })
}
