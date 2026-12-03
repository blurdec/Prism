import 'server-only'
import { channelPermissions, discordFetch, discordRead, readChannelPermissionContext, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { permissionBits as permissions } from '@/lib/discord/permissions'
import { reserveChannelRename } from './channel-cooldown'
import { rolePermissionOptions, type ResourceChange } from './resource-changes'

const admin = 1n << 3n
const all = (1n << 64n) - 1n
const editable = rolePermissionOptions.reduce((mask, option) => mask | (1n << BigInt(option[0])), 0n)

type Context = NonNullable<Awaited<ReturnType<typeof readChannelPermissionContext>>>
type Role = { id: string; name: string; position: number; managed: boolean; permissions: bigint }

export class ResourceError extends Error {
  constructor(readonly status: number, message: string) { super(message) }
}

function bits(value: unknown) {
  return typeof value === 'string' && /^\d{1,20}$/.test(value) ? BigInt(value) : 0n
}

function roleList(context: Context): Role[] {
  return context.roles.flatMap(role => isRecord(role) && isSnowflake(role.id) && typeof role.name === 'string'
    && typeof role.position === 'number' && typeof role.managed === 'boolean'
    ? [{ id: role.id, name: role.name, position: role.position, managed: role.managed, permissions: bits(role.permissions) }] : [])
}

function above(higher: Role | undefined, lower: Role | undefined) {
  return !!higher && (!lower || higher.position > lower.position ||
    (higher.position === lower.position && BigInt(higher.id) < BigInt(lower.id)))
}

function highest(roles: Role[], ids: unknown[]) {
  return roles.reduce<Role | undefined>((best, role) => ids.includes(role.id) && above(role, best) ? role : best, undefined)
}

function guildPermissions(roles: Role[], member: string, owner: unknown, guildId: string, memberRoles: unknown[]) {
  const mask = roles.reduce((value, role) => role.id === guildId || memberRoles.includes(role.id) ? value | role.permissions : value, 0n)
  return member === owner || (mask & admin) !== 0n ? all : mask
}

function requireBits(value: bigint, required: bigint, message: string) {
  if ((value & required) !== required) throw new ResourceError(403, message)
}

async function write(config: DiscordBotConfig, path: string, actorId: string, method: string, data?: unknown, reason = '') {
  const response = await discordFetch(config, path, {
    method,
    headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent(`Prism Dashboard by Discord user ${actorId}${reason ? ': ' + reason : ''}`) },
    ...(data === undefined ? {} : { body: JSON.stringify(data) }),
  })
  await response.body?.cancel().catch(() => {})
  if (response.ok) return
  if (response.status === 429) throw new ResourceError(429, 'Discord is limiting requests. Refresh before retrying.')
  if (response.status === 403 || response.status === 404) throw new ResourceError(response.status, 'Discord denied the operation or the resource was removed.')
  if (response.status === 400) throw new ResourceError(409, 'Discord rejected the change. Check the resource and try again.')
  throw new ResourceError(502, 'Discord could not confirm the change. Refresh before retrying.')
}

export async function changeDiscordResource(config: DiscordBotConfig, guildId: string, actorId: string, change: ResourceChange) {
  const context = await readChannelPermissionContext(config, guildId, actorId)
  if (!context) throw new ResourceError(403, 'Prism or your account cannot access this server.')
  const roles = roleList(context)
  if (!roles.some(role => role.id === guildId)) throw new ResourceError(502, 'Discord did not return the server role hierarchy.')
  const viewerBits = guildPermissions(roles, actorId, context.ownerId, guildId, context.viewerRoles)
  const botBits = guildPermissions(roles, config.discordBotId, context.ownerId, guildId, context.botRoles)
  const actorTop = highest(roles, context.viewerRoles)
  const botTop = highest(roles, context.botRoles)
  const owner = actorId === context.ownerId
  const guild = `/guilds/${guildId}`

  if (change.kind === 'moderation') {
    const required = { kick: permissions.KICK_MEMBERS, ban: permissions.BAN_MEMBERS, timeout: permissions.MODERATE_MEMBERS }[change.action]
    requireBits(viewerBits & botBits, required, 'Your account and Prism both need the relevant moderation permission.')
    const memberPath = guild + '/members/' + change.userId
    const member = await discordRead(config, memberPath)
    if (!isRecord(member) || !Array.isArray(member.roles) || change.userId === context.ownerId || change.userId === config.discordBotId
      || change.userId === actorId || (!owner && !above(actorTop, highest(roles, member.roles))) || !above(botTop, highest(roles, member.roles))) {
      throw new ResourceError(403, 'Choose another member below both your highest role and Prism’s highest role.')
    }
    if (change.action === 'kick') return write(config, memberPath, actorId, 'DELETE', undefined, change.reason)
    if (change.action === 'ban') return write(config, guild + '/bans/' + change.userId, actorId, 'PUT', { delete_message_seconds: 0 }, change.reason)
    if (guildPermissions(roles, change.userId, context.ownerId, guildId, member.roles) === all) {
      throw new ResourceError(403, 'Discord does not allow timeouts for administrators.')
    }
    return write(config, memberPath, actorId, 'PATCH', {
      communication_disabled_until: change.minutes === 0 ? null : new Date(Date.now() + change.minutes * 60_000).toISOString(),
    }, change.reason)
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
    const row = await discordRead(config, '/channels/' + id)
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
  if (change.kind !== 'channel-edit' && change.kind !== 'channel-rename' && change.kind !== 'channel-position' && change.kind !== 'channel-lock' && change.kind !== 'channel-delete') return

  const target = await channelFor(change.id, change.kind === 'channel-lock' ? manage | permissions.MANAGE_ROLES : manage)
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
