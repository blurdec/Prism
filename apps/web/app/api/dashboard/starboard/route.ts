import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import * as tdb from '@/lib/community/tools-db'
import { pickerChannels, relayConfigured } from '@/lib/community/request'
import { parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'starboard')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, stats] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined), tdb.starboardStats(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settingsOrDefault(settings).starboard, databaseAvailable: settings !== undefined && stats !== null, stats,
      channels: pickerChannels(channels, [0, 5, 15]), relayConfigured: relayConfigured(),
      permissions: { readHistory: has(context.botBits, p.READ_MESSAGE_HISTORY) },
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'starboard') ? null : 'Check the starboard channel, emoji and threshold.', 'starboard')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'starboard')
  if (!change || change.module !== 'starboard') return fail(400, 'Check the starboard channel, emoji and threshold.')
  const { bot, guildId, viewer } = auth
  try {
    if (change.settings.enabled && change.settings.channelId) {
      const context = await readGuildContext(bot, guildId, viewer.id)
      if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
      if (!has(context.botBits, p.READ_MESSAGE_HISTORY)) return fail(403, 'Prism needs Read Message History to count reactions.')
      if (!await canUseNotificationChannel(bot, guildId, change.settings.channelId, viewer.id, true))
        return fail(403, 'Choose a starboard channel where you and Prism can view, send messages and embed links.')
    }
    await saveToolModule(auth, change, false)
    return json({ settings: change.settings })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
