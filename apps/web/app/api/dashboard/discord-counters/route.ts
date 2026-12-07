import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'
import { relayConfigured } from '@/lib/community/request'
import { listRenameChannels } from '@/lib/community/channel-rename-access'
import { parseDiscordCounter } from '@/lib/community/discord-counters'
import { readDiscordCounters, saveDiscordCounter } from '@/lib/community/discord-counters-server'
import { readShop } from '@/lib/community/shop-server'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)
const invalid = 'Choose a metric, channel and valid lowercase prefix.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [channels, counters, shop] = await Promise.all([
      listRenameChannels(auth), readDiscordCounters(auth.config, auth.guildId), readShop(auth.config, auth.guildId),
    ])
    if (!channels) return fail(403, 'Add Prism to this server to configure Discord Counters.')
    return json({ channels, counters, shopChannelId: shop?.rule.enabled ? shop.rule.channelId : null, relayConfigured: relayConfigured() })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load the Discord counters.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => parseDiscordCounter(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const rule = parseDiscordCounter(auth.changes)
  if (!rule) return fail(400, invalid)

  try {
    if (rule.enabled) {
      const channels = await listRenameChannels(auth)
      if (!channels?.some(channel => channel.id === rule.channelId)) {
        return fail(403, 'Choose a channel that you and Prism can view and manage.')
      }
    }
    const saved = await saveDiscordCounter(auth.config, auth.guildId, auth.guildName, rule)
    if (saved === 'channel-in-use') return fail(409, 'Choose a channel without another Discord Counter or an active Shop Status schedule.')
    if (saved === 'busy') return fail(409, 'Prism is updating this counter. Try again in a moment.')
    return json({ saved: true })
  } catch {
    return fail(502, 'Could not save the Discord counter.')
  }
}
