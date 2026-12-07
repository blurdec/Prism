import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { isSnowflake } from '@/types/discord'
import * as db from '@/lib/community/database'
import { desiredGuildCommands, syncGuildCommands } from '@/lib/community/commands'
import { pageNumber, pickerChannels, pickerRoles } from '@/lib/community/request'
import { defaultCommunity, isRecord, parseCommunityChange, type TicketSettings } from '@/lib/community/settings'
import { panelPayload, signTranscriptLink, ticketBotPermissions } from '@/lib/community/tickets'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

type Action = { action: 'panel'; channelId: string } | { action: 'transcript'; ticketId: string }

function parseAction(value: unknown): Action | null {
  if (!isRecord(value)) return null
  if (value.action === 'panel' && Object.keys(value).length === 2 && isSnowflake(value.channelId)) return { action: 'panel', channelId: value.channelId }
  if (value.action === 'transcript' && Object.keys(value).length === 2 && typeof value.ticketId === 'string' && /^[1-9][0-9]{0,18}$/.test(value.ticketId))
    return { action: 'transcript', ticketId: value.ticketId }
  return null
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'tickets')
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  const status = request.nextUrl.searchParams.get('status') === 'closed' ? 'closed' : 'active'
  const page = pageNumber(request.nextUrl.searchParams.get('page'))
  if (!page) return fail(400, 'Invalid page.')
  try {
    const [context, channels, settings, list] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined),
      db.listTickets(config, guildId, status, page).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settings?.tickets ?? defaultCommunity().tickets,
      databaseAvailable: settings !== undefined && list !== null,
      roles: pickerRoles(context, guildId),
      categories: pickerChannels(channels, [4]),
      channels: pickerChannels(channels, [0, 5]),
      permissions: { prism: has(context.botBits, ticketBotPermissions), you: context.owner || has(context.viewerBits, p.MANAGE_GUILD) },
      tickets: list?.tickets ?? [], total: list?.total ?? 0, status, page,
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'tickets') ? null : 'Check the highlighted ticket settings and their limits.', 'tickets')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'tickets')
  if (!change || change.module !== 'tickets') return fail(400, 'Check the highlighted ticket settings and their limits.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const [context, channels] = await Promise.all([readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id)])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const next: TicketSettings = { ...change.settings }
    if (next.categoryId && !channels.some(channel => channel.id === next.categoryId && channel.type === 4))
      return fail(403, 'Choose a category that both you and Prism can see.')
    if (next.staffRoleId && (next.staffRoleId === guildId || !context.roles.some(role => role.id === next.staffRoleId)))
      return fail(403, 'Choose a staff role that exists in this server.')
    if (next.enabled && !has(context.botBits, ticketBotPermissions))
      return fail(403, 'Prism needs View Channels, Send Messages, Read Message History, Manage Channels and Manage Roles to run tickets.')
    if (next.logChannelId && !await canUseNotificationChannel(bot, guildId, next.logChannelId, viewer.id, false))
      return fail(403, 'Choose a log channel where you and Prism can view and send messages.')
    // The published panel is tracked by Prism, not edited from the form.
    const stored = await db.readCommunitySettings(config, guildId)
    next.panelChannelId = stored?.tickets.panelChannelId ?? null
    next.panelMessageId = stored?.tickets.panelMessageId ?? null
    await db.saveCommunityModule(config, guildId, guildName, viewer.id, { module: 'tickets', settings: next })
    // /ticket appears in Discord while tickets are on and disappears when they are turned off.
    const notice = await syncGuildCommands(bot, guildId, desiredGuildCommands({ ...(stored ?? defaultCommunity()), tickets: next }))
      .catch(() => 'Saved, but Prism could not update the server’s slash commands. Save again to retry.')
    return json({ settings: next, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => parseAction(changes) ? null : 'Invalid ticket action.', 'tickets')
  if (auth instanceof Response) return auth
  const action = parseAction(auth.changes)!
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    if (action.action === 'transcript') {
      const ticket = await db.readTicket(config, guildId, action.ticketId)
      if (!ticket || ticket.status !== 'closed' || !ticket.transcript) return fail(404, 'This ticket has no saved transcript.')
      await db.audit(config, guildId, guildName, viewer.id, 'ticket.transcript_viewed', { ticketId: ticket.id, targetId: ticket.ownerId })
      return json(signTranscriptLink(config.origin, config.sessionSecret, guildId, ticket.id))
    }
    const settings = await db.readCommunitySettings(config, guildId)
    const tickets = settings?.tickets
    if (!tickets?.enabled) return fail(409, 'Turn on tickets and save the settings before publishing a panel.')
    if (!await canUseNotificationChannel(bot, guildId, action.channelId, viewer.id, false))
      return fail(403, 'Choose a channel where you and Prism can view and send messages.')
    const payload = panelPayload(tickets)
    let messageId: string | null = null
    if (tickets.panelMessageId && tickets.panelChannelId === action.channelId) {
      const edited = await discordFetch(bot, `/channels/${action.channelId}/messages/${tickets.panelMessageId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      })
      if (edited.ok) messageId = tickets.panelMessageId
      await edited.body?.cancel().catch(() => {})
    }
    if (!messageId) {
      const posted = await discordFetch(bot, `/channels/${action.channelId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
      })
      const body: unknown = posted.ok ? await posted.json().catch(() => null) : (await posted.body?.cancel().catch(() => {}), null)
      if (!isRecord(body) || !isSnowflake(body.id)) return fail(posted.status === 429 ? 429 : 502, 'Discord did not accept the panel. Check Prism’s permissions in that channel.')
      messageId = body.id
    }
    await db.savePanelMessage(config, guildId, action.channelId, messageId)
    await db.audit(config, guildId, guildName, viewer.id, 'ticket.panel_posted', { channelId: action.channelId }).catch(() => {})
    return json({ panelChannelId: action.channelId, panelMessageId: messageId, edited: messageId === tickets.panelMessageId })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
