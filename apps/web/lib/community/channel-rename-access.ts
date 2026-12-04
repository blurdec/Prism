import 'server-only'
import { permissionBits } from '@/lib/discord/permissions'
import { channelPermissions, discordRead, readChannelPermissionContext } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { has, type Authorized } from '@/lib/safety/request'
import { isSnowflake } from '@/types/discord'

export const renameChannelTypes = [0, 2, 5]
export const channelRenameLockKey = (guildId: string) => 'prism:channel-rename:' + guildId

export async function listRenameChannels({ bot, viewer, guildId }: Authorized) {
  const [channels, context] = await Promise.all([
    discordRead(bot, '/guilds/' + guildId + '/channels'),
    readChannelPermissionContext(bot, guildId, viewer.id),
  ])
  if (!Array.isArray(channels) || !context) return null

  const required = permissionBits.VIEW_CHANNEL | permissionBits.MANAGE_CHANNELS
  return channels.flatMap(channel => {
    if (!isRecord(channel) || !isSnowflake(channel.id) || typeof channel.name !== 'string'
      || (channel.guild_id !== undefined && channel.guild_id !== guildId)
      || typeof channel.type !== 'number' || !renameChannelTypes.includes(channel.type) || !Array.isArray(channel.permission_overwrites)) return []
    const overwrites = channel.permission_overwrites
    const permitted = (id: string, roles: unknown[]) =>
      context.ownerId === id || has(channelPermissions(guildId, id, roles, context.roles, overwrites), required)
    return permitted(viewer.id, context.viewerRoles) && permitted(bot.discordBotId, context.botRoles) ? [{ id: channel.id, name: channel.name }] : []
  })
}
