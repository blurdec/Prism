import type { NextRequest } from 'next/server'
import { autoReactLimit, parseAutoReactChange } from '@/lib/community/auto-reacts'
import { listAutoReacts, saveAutoReact } from '@/lib/community/auto-reacts-server'
import { relayConfigured } from '@/lib/community/request'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { channelPermissions, discordRead, readChannelPermissionContext, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { authorize, fail, has, json } from '@/lib/safety/request'
import { isSnowflake } from '@/types/discord'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Choose a channel and enter a Unicode reaction or custom reaction as name:ID.'
const canRead = p.VIEW_CHANNEL | p.READ_MESSAGE_HISTORY

async function readChannels(bot: DiscordBotConfig, guildId: string, viewerId: string) {
  const [channels, context] = await Promise.all([
    discordRead(bot, `/guilds/${guildId}/channels`),
    readChannelPermissionContext(bot, guildId, viewerId),
  ])
  if (!Array.isArray(channels) || !context) return null
  const liveIds = new Set(channels.filter(isRecord).map(channel => channel.id).filter(isSnowflake))
  const visible = channels.flatMap(channel => {
    if (!isRecord(channel) || !isSnowflake(channel.id) || typeof channel.name !== 'string'
      || (channel.type !== 0 && channel.type !== 5) || !Array.isArray(channel.permission_overwrites)) return []
    const viewer = channelPermissions(guildId, viewerId, context.viewerRoles, context.roles, channel.permission_overwrites)
    if (context.ownerId !== viewerId && !has(viewer, canRead)) return []
    const botBits = channelPermissions(guildId, bot.discordBotId, context.botRoles, context.roles, channel.permission_overwrites)
    return [{ id: channel.id, name: channel.name, canReact: has(botBits, canRead | p.ADD_REACTIONS) }]
  })
  return { liveIds, visible }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [access, rules] = await Promise.all([readChannels(bot, guildId, viewer.id), listAutoReacts(config, guildId)])
    if (!access) return fail(403, 'Prism can’t read this server’s channels. Make sure Prism is still in the server, then refresh.')
    const visible = new Set(access.visible.map(channel => channel.id))
    return json({
      channels: access.visible, rules: rules.filter(rule => visible.has(rule.channelId) || !access.liveIds.has(rule.channelId)),
      relayConfigured: relayConfigured(),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load Auto Reacts. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => parseAutoReactChange(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, guildName, viewer } = auth
  const change = parseAutoReactChange(auth.changes)
  if (!change) return fail(400, invalid)
  try {
    const access = await readChannels(bot, guildId, viewer.id)
    if (!access) return fail(403, 'Prism can’t read this server’s channels. Make sure Prism is still in the server, then refresh.')
    const channel = access.visible.find(item => item.id === change.channelId)
    if (!channel && (change.reaction || access.liveIds.has(change.channelId))) {
      return fail(403, 'Choose a text or announcement channel you can read in this server.')
    }
    if (change.reaction && !channel?.canReact) return fail(403, 'Prism needs View Channel, Read Message History and Add Reactions in that channel.')
    if (change.reaction?.key.startsWith('custom:')) {
      const id = change.reaction.key.slice('custom:'.length)
      const emoji = await discordRead(bot, `/guilds/${guildId}/emojis/${id}`)
      if (!isRecord(emoji) || emoji.id !== id || emoji.available === false || `${emoji.name}:${id}` !== change.reaction.api) {
        return fail(400, 'Choose an available custom reaction from this server, using its current name and ID.')
      }
    }
    if (!await saveAutoReact(config, guildId, guildName, change)) {
      return fail(409, `This server already has ${autoReactLimit} Auto Reacts channels. Remove a rule first.`)
    }
    return json({ saved: true })
  } catch {
    return fail(502, 'Could not confirm the change. Reload the rules before retrying.')
  }
}
