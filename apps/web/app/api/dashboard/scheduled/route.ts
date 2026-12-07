import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { canUseNotificationChannel, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import * as tdb from '@/lib/community/tools-db'
import { pickerChannels, relayConfigured } from '@/lib/community/request'
import { parseCommunityChange, toolLimits } from '@/lib/community/settings'
import { parseScheduleAction } from '@/lib/community/tool-requests'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'scheduled')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [channels, settings, messages, reminders] = await Promise.all([
      listVisibleGuildChannels(bot, guildId, viewer.id), db.readCommunitySettings(config, guildId).catch(() => undefined),
      tdb.listScheduled(config, guildId, 'message').catch(() => null), tdb.listScheduled(config, guildId, 'reminder').catch(() => null),
    ])
    if (!channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      reminders: settingsOrDefault(settings).reminders, databaseAvailable: settings !== undefined && messages !== null,
      messages: messages ?? [], activeReminders: (reminders ?? []).filter(row => row.status === 'scheduled').length,
      channels: pickerChannels(channels, [0, 5]), relayConfigured: relayConfigured(), limit: toolLimits.scheduledPerGuild,
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024,
    changes => parseCommunityChange(changes, 'reminders') ? null : 'Check the reminder settings.', 'scheduled')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'reminders')
  if (!change || change.module !== 'reminders') return fail(400, 'Check the reminder settings.')
  try {
    const notice = await saveToolModule(auth, change, true)
    return json({ reminders: change.settings, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseScheduleAction(changes) ? null : 'Choose a channel, write the message and pick a time at least a minute from now.', 'scheduled')
  if (auth instanceof Response) return auth
  const action = parseScheduleAction(auth.changes)
  if (!action) return fail(400, 'Choose a channel, write the message and pick a time at least a minute from now.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    if (action.action === 'cancel') {
      const row = await tdb.cancelScheduled(config, guildId, action.id)
      if (!row) return fail(404, 'That message was already sent or cancelled.')
      await db.audit(config, guildId, guildName, viewer.id, 'scheduled.cancelled', { scheduledId: row.id, kind: row.kind }).catch(() => {})
      return json({ cancelled: row })
    }
    if (!await canUseNotificationChannel(bot, guildId, action.channelId, viewer.id, false))
      return fail(403, 'Choose a channel where you and Prism can view and send messages.')
    const result = await tdb.createScheduled(config, guildId, guildName, {
      requestKey: 'dash:' + action.requestId, kind: 'message', channelId: action.channelId, userId: null, content: action.content,
      repeatHours: action.repeatHours, runAt: action.runAt, createdBy: viewer.id,
    }, toolLimits.scheduledPerGuild)
    if (result.status === 'limit') return fail(409, `This server already has ${toolLimits.scheduledPerGuild} scheduled messages. Cancel one first.`)
    if (result.status === 'created') await db.audit(config, guildId, guildName, viewer.id, 'scheduled.created',
      { scheduledId: result.id, channelId: action.channelId, repeatHours: action.repeatHours }).catch(() => {})
    return json({ id: result.id, duplicate: result.status === 'duplicate' }, result.status === 'created' ? 201 : 200)
  } catch {
    return fail(502, 'Could not reach Discord or the database. Try again.')
  }
}
