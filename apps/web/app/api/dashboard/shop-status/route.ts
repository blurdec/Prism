import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { channelPermissions, discordRead, readChannelPermissionContext } from '@/lib/notifications/discord'
import { authorize, fail, has, json } from '@/lib/safety/request'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { relayConfigured } from '@/lib/community/request'
import { parseShop, shopChannelTypes } from '@/lib/community/shop'
import { readShop, saveShop } from '@/lib/community/shop-server'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Check the channel, days, time zone, hours and names.'

async function eligibleChannels(auth: Exclude<Awaited<ReturnType<typeof authorize>>, Response>) {
  const { bot, viewer, guildId } = auth
  const [channels, context] = await Promise.all([
    discordRead(bot, '/guilds/' + guildId + '/channels'),
    readChannelPermissionContext(bot, guildId, viewer.id),
  ])
  if (!Array.isArray(channels) || !context) return null

  const required = p.VIEW_CHANNEL | p.MANAGE_CHANNELS
  return channels.flatMap(channel => {
    if (!isRecord(channel) || !isSnowflake(channel.id) || typeof channel.name !== 'string'
      || typeof channel.type !== 'number' || !shopChannelTypes.includes(channel.type) || !Array.isArray(channel.permission_overwrites)) return []
    const overwrites = channel.permission_overwrites
    const permitted = (id: string, roles: unknown[]) =>
      context.ownerId === id || has(channelPermissions(guildId, id, roles, context.roles, overwrites), required)
    return permitted(viewer.id, context.viewerRoles) && permitted(bot.discordBotId, context.botRoles) ? [{ id: channel.id, name: channel.name }] : []
  })
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [channels, view] = await Promise.all([eligibleChannels(auth), readShop(auth.config, auth.guildId)])
    if (!channels) return fail(403, 'Add Prism to this server to configure a shop status channel.')
    return json({ channels, view, relayConfigured: relayConfigured() })
  } catch {
    return fail(502, 'Could not load the shop schedule.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseShop(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const rule = parseShop(auth.changes)
  if (!rule) return fail(400, invalid)

  try {
    if (rule.enabled) {
      const channels = await eligibleChannels(auth)
      if (!channels?.some(channel => channel.id === rule.channelId)) {
        return fail(403, 'Choose a channel where both you and Prism have View Channel and Manage Channels.')
      }
    }
    if (!await saveShop(auth.config, auth.guildId, auth.guildName, rule)) {
      return fail(409, 'Prism is checking this schedule. Try saving again in a moment.')
    }
    return json({ saved: true })
  } catch {
    return fail(502, 'Could not save the shop schedule.')
  }
}
