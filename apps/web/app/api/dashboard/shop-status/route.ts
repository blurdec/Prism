import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'
import { relayConfigured } from '@/lib/community/request'
import { listRenameChannels } from '@/lib/community/channel-rename-access'
import { parseShop } from '@/lib/community/shop'
import { readShop, saveShop, ShopChannelConflictError } from '@/lib/community/shop-server'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Check the channel, days, time zone, hours and names.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [channels, view] = await Promise.all([listRenameChannels(auth), readShop(auth.config, auth.guildId)])
    if (!channels) return fail(403, 'Add Prism to this server to configure a shop status channel.')
    return json({ channels, view, relayConfigured: relayConfigured() })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load the shop schedule.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseShop(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const rule = parseShop(auth.changes)
  if (!rule) return fail(400, invalid)

  try {
    if (rule.enabled) {
      const channels = await listRenameChannels(auth)
      if (!channels?.some(channel => channel.id === rule.channelId)) {
        return fail(403, 'Choose a channel where both you and Prism have View Channel and Manage Channels.')
      }
    }
    if (!await saveShop(auth.config, auth.guildId, auth.guildName, rule)) {
      return fail(409, 'Prism is checking this schedule. Try saving again in a moment.')
    }
    return json({ saved: true })
  } catch (error) {
    if (error instanceof ShopChannelConflictError) return fail(409, error.message)
    return fail(502, 'Could not save the shop schedule.')
  }
}
