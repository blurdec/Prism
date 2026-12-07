import type { NextRequest } from 'next/server'
import { relayConfigured } from '@/lib/community/request'
import { parseReactionRoleChange } from '@/lib/community/reaction-roles'
import { deleteReactionRole, finishReactionRole, listReactionRoles, reserveReactionRole } from '@/lib/community/reaction-roles-server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { eligibleButtonRoles } from '@/lib/discord/button-roles'
import { permissionBits as p } from '@/lib/discord/permissions'
import { channelPermissions, discordFetch, discordRead, listVisibleGuildChannels, readChannelPermissionContext } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { authorize, fail, has, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Choose a Discord channel, message, reaction and role.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [roles, channelList, rules] = await Promise.all([
      eligibleButtonRoles(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      listReactionRoles(config, guildId),
    ])
    if (!roles || !channelList) return fail(403, 'Prism can’t read this server’s roles or channels. Make sure Prism is still in the server, then refresh.')
    const channels = channelList.filter(channel => channel.type === 0 || channel.type === 5)
    const visible = new Set(channels.map(channel => channel.id))
    return json({ roles, channels, rules: rules.filter(rule => visible.has(rule.channelId)), relayConfigured: relayConfigured() })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load reaction roles. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseReactionRoleChange(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, guildName, viewer } = auth
  const change = parseReactionRoleChange(auth.changes, guildId)
  if (!change) return fail(400, invalid)
  try {
    if (change.action === 'remove') {
      await deleteReactionRole(config, guildId, change)
      return json({ saved: true })
    }

    const [channel, context, roles] = await Promise.all([
      discordRead(bot, `/channels/${change.channelId}`),
      readChannelPermissionContext(bot, guildId, viewer.id),
      eligibleButtonRoles(bot, guildId, viewer.id),
    ])
    if (!roles?.some(role => role.id === change.roleId)) return fail(403, 'Choose an ordinary role below both Prism and your highest role.')
    if (!context || !isRecord(channel) || channel.guild_id !== guildId || (channel.type !== 0 && channel.type !== 5)
      || !Array.isArray(channel.permission_overwrites)) return fail(403, 'Choose a text channel in this server.')
    const required = p.VIEW_CHANNEL | p.READ_MESSAGE_HISTORY
    const viewerBits = channelPermissions(guildId, viewer.id, context.viewerRoles, context.roles, channel.permission_overwrites)
    const botBits = channelPermissions(guildId, bot.discordBotId, context.botRoles, context.roles, channel.permission_overwrites)
    if ((context.ownerId !== viewer.id && !has(viewerBits, required)) || !has(botBits, required | p.ADD_REACTIONS)) {
      return fail(403, 'You and Prism need Read Message History. Prism also needs Add Reactions in that channel.')
    }

    const path = `/channels/${change.channelId}/messages/${change.messageId}`
    const message = await discordRead(bot, path)
    if (!isRecord(message) || message.id !== change.messageId || message.channel_id !== change.channelId) {
      return fail(404, 'Discord could not find that message in the selected channel.')
    }
    if (!await reserveReactionRole(config, guildId, guildName, change)) {
      return fail(409, 'That reaction or role already has a rule, or this server reached the 30-rule limit.')
    }

    const seeded = await discordFetch(bot, `${path}/reactions/${encodeURIComponent(change.reaction.api)}/@me`, { method: 'PUT' }).catch(() => null)
    await seeded?.body?.cancel().catch(() => {})
    if (!seeded?.ok) {
      await deleteReactionRole(config, guildId, { ...change, key: change.reaction.key }, change.roleId)
      return seeded?.status === 429 ? fail(429, 'Discord is rate limiting reactions. Try again shortly.')
        : fail(422, 'Discord did not add the reaction. Check the reaction and channel permissions.')
    }
    if (!await finishReactionRole(config, guildId, change)) return fail(409, 'The rule changed while Prism placed the reaction. Reload the rules.')
    return json({ saved: true }, 201)
  } catch {
    return fail(502, 'Could not confirm the change. Reload the rules before retrying.')
  }
}
