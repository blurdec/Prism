import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { listVisibleGuildChannels } from '@/lib/notifications/discord'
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
  const auth = await authorize(request, false, reads, 4096, undefined, 'chambers')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, chambers] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined), tdb.listChambers(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settingsOrDefault(settings).chambers, databaseAvailable: settings !== undefined && chambers !== null,
      channels: pickerChannels(channels, [2, 4]), chambers: chambers ?? [], relayConfigured: relayConfigured(),
      permissions: {
        manageChannels: { you: context.owner || has(context.viewerBits, p.MANAGE_CHANNELS), prism: has(context.botBits, p.MANAGE_CHANNELS) },
        moveMembers: has(context.botBits, p.MOVE_MEMBERS), manageRoles: has(context.botBits, p.MANAGE_ROLES),
      },
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'chambers') ? null : 'Choose a lobby voice channel and a category.', 'chambers')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'chambers')
  if (!change || change.module !== 'chambers') return fail(400, 'Choose a lobby voice channel and a category.')
  const { bot, guildId, viewer } = auth
  const chambers = change.settings
  try {
    if (chambers.enabled) {
      const [context, channels] = await Promise.all([readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id)])
      if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
      if (!(context.owner || has(context.viewerBits, p.MANAGE_CHANNELS)) || !has(context.botBits, p.MANAGE_CHANNELS) || !has(context.botBits, p.MOVE_MEMBERS))
        return fail(403, 'Your account needs Manage Channels, and Prism needs Manage Channels and Move Members.')
      if (!channels.some(channel => channel.id === chambers.lobbyChannelId && channel.type === 2)) return fail(400, 'Choose a voice channel you and Prism can see as the lobby.')
      if (!channels.some(channel => channel.id === chambers.categoryId && channel.type === 4)) return fail(400, 'Choose a category you and Prism can see.')
    }
    const notice = await saveToolModule(auth, change, true)
    return json({ settings: chambers, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
