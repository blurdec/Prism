import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, listMessageChannels } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'
import { relayConfigured } from '@/lib/community/request'
import { parseStickyChange } from '@/lib/community/sticky'
import { readStickySettings, saveSticky } from '@/lib/community/sticky-server'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Choose a channel, enter up to 2,000 characters, and set a cooldown from 60 to 3,600 seconds. Optional expiry must be within the next 365 days.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [channels, rules] = await Promise.all([
      listMessageChannels(bot, guildId, viewer.id),
      readStickySettings(config, guildId),
    ])
    const visible = new Set(channels.map(channel => channel.id))
    return json({
      channels,
      rules: rules.filter(rule => visible.has(rule.channelId)),
      unavailableChannels: rules.filter(rule => !visible.has(rule.channelId)).map(rule => rule.channelId),
      relayConfigured: relayConfigured(),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load sticky messages. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 16384, changes => parseStickyChange(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, guildName, viewer } = auth
  const change = parseStickyChange(auth.changes)
  if (!change) return fail(400, invalid)
  try {
    if (change.content !== null && !await canUseNotificationChannel(bot, guildId, change.channelId, viewer.id, false)) {
      return fail(403, 'Choose a channel where you and Prism can view and send messages.')
    }
    await saveSticky(config, guildId, guildName, change)
    return json({ saved: true })
  } catch {
    return fail(502, 'Could not save the sticky message. Try again.')
  }
}
