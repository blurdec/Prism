import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, json, readGuildContext } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import { pickerChannels } from '@/lib/community/request'
import { parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { partnerBoard } from '@/lib/community/partners-server'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Check the partner channel, title, message (up to 1,000 characters), colour and image link.'

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'community')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, board] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined), partnerBoard(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    // Names for the staff table; someone who left the server keeps their ID.
    const named = await Promise.all((board ?? []).map(async row => {
      const response = await discordFetch(bot, `/guilds/${guildId}/members/${row.staffId}`).catch(() => null)
      const member: unknown = response?.ok ? await response.json().catch(() => null) : (await response?.body?.cancel().catch(() => {}), null)
      const record = typeof member === 'object' && member !== null ? member as { nick?: unknown; user?: { global_name?: unknown; username?: unknown } } : null
      const name = [record?.nick, record?.user?.global_name, record?.user?.username].find((value): value is string => typeof value === 'string' && value.length > 0)
      return { ...row, name: name ?? null }
    }))
    return json({
      settings: settingsOrDefault(settings).partners, databaseAvailable: settings !== undefined && board !== null, board: named,
      channels: pickerChannels(channels, [0, 5]),
      roles: context.roles.filter(role => role.id !== guildId && !role.managed).sort((a, b) => b.position - a.position).map(role => ({ id: role.id, name: role.name })),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 8192, changes => parseCommunityChange(changes, 'partners') ? null : invalid, 'community')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'partners')
  if (!change || change.module !== 'partners') return fail(400, invalid)
  const { bot, guildId, viewer } = auth
  try {
    if (change.settings.enabled && change.settings.channelId
      && !await canUseNotificationChannel(bot, guildId, change.settings.channelId, viewer.id, true))
      return fail(403, 'Choose a partner channel where you and Prism can view, send messages and embed links.')
    const warning = await saveToolModule(auth, change, true)
    return json({ settings: change.settings, notice: warning })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
