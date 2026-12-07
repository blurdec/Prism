import type { NextRequest } from 'next/server'
import { parseHoneypotSettings } from '@/lib/community/honeypot'
import { honeypotChannels, readHoneypot, saveHoneypot } from '@/lib/community/honeypot-server'
import { relayConfigured } from '@/lib/community/request'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Choose two different channels to enable honeypot alerts.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const [channels, settings] = await Promise.all([
      honeypotChannels(auth.bot, auth.guildId, auth.viewer.id),
      readHoneypot(auth.config, auth.guildId),
    ])
    if (!channels) return fail(403, 'Add Prism to this server before selecting channels.')
    return json({ ...channels, settings, relayConfigured: relayConfigured() })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load honeypot settings.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => parseHoneypotSettings(changes) ? null : invalid)
  if (auth instanceof Response) return auth
  const settings = parseHoneypotSettings(auth.changes)
  if (!settings) return fail(400, invalid)
  try {
    if (settings.enabled) {
      const channels = await honeypotChannels(auth.bot, auth.guildId, auth.viewer.id)
      if (!channels?.visible.some(channel => channel.id === settings.watchChannelId)
        || !channels.privateAlerts.some(channel => channel.id === settings.alertChannelId)) {
        return fail(403, 'Choose a visible watched channel and a separate alert channel hidden from @everyone where Prism can send messages.')
      }
    }
    if (!await saveHoneypot(auth.config, auth.guildId, auth.guildName, settings)) {
      return fail(409, 'Prism is sending a honeypot alert. Try saving again in a moment.')
    }
    return json({ saved: true })
  } catch {
    return fail(502, 'Could not save honeypot settings.')
  }
}
