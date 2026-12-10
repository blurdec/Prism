import 'server-only'
import { levelImageUrl } from './level-image'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { permissionBits as p } from '@/lib/discord/permissions'
import { readBotContext, nonceFor } from '@/lib/safety/engine'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import { isSnowflake } from '@/types/discord'
import * as db from './database'
import { avatarUrl, earnsXp, levelCopy, levelFromXp, levelUpPayload, levelsText, memberName, rankText, rewardChanges, rollXp } from './levels'
import { giveawayPattern, giveawayPayload, winnerAnnouncement } from './posts'
import { bumpActivity } from './activity-server'
import { canRunCustomCommand, isRecord, ruleApplies, type CommunitySettings, type LevelSettings, type TicketProduct } from './settings'
import {
  buildTranscript, isTicketId, parseTicketCustomId, signTranscriptLink, ticketActionId, ticketOpenId, ticketBotPermissions, ticketChannelName, ticketGuestPermissions, ticketLogPayload, ticketOverwrites,
  ticketWelcomePayload, transcriptMessageLimit,
  parseTicketRating, ticketRatingPayload, orderPayload, pickedProduct,
} from './tickets'

// Discord-facing work for Wave 2: ticket buttons, giveaway entries, custom commands, /rank, and
// message events (Light XP and Rays autoresponders) relayed by the Member Worker.

export type Runtime = {
  config: DashboardConfig
  botId: string
  origin: string
  discord(path: string, init?: RequestInit): Promise<Response>
}

type Member = { userId: string; name: string; roles: string[]; permissions: bigint; bot: boolean }
export type InteractionContext = { guildId: string; channelId: string; messageId: string | null; member: Member; guildName: string; locale?: 'th' | 'en' }

async function body(response: Response | null): Promise<unknown> {
  if (!response?.ok) { await response?.body?.cancel().catch(() => {}); return null }
  return response.json().catch(() => null)
}

const send = (rt: Runtime, path: string, method: string, payload?: unknown, reason?: string) => rt.discord(path, {
  method,
  headers: { ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }), ...(reason ? { 'X-Audit-Log-Reason': encodeURIComponent(reason) } : {}) },
  body: payload === undefined ? undefined : JSON.stringify(payload),
}).catch(() => null)

async function done(response: Response | null) {
  await response?.body?.cancel().catch(() => {})
  return response?.ok ?? false
}

export function readInteractionContext(payload: Record<string, unknown>): InteractionContext | null {
  const member = isRecord(payload.member) ? payload.member : null
  const user = member && isRecord(member.user) ? member.user : null
  const message = isRecord(payload.message) ? payload.message : null
  if (!isSnowflake(payload.guild_id) || !isSnowflake(payload.channel_id) || !member || !user || !isSnowflake(user.id)
    || !Array.isArray(member.roles) || typeof member.permissions !== 'string' || !/^\d{1,30}$/.test(member.permissions)) return null
  return {
    guildId: payload.guild_id, channelId: payload.channel_id, messageId: message && isSnowflake(message.id) ? message.id : null,
    guildName: '', locale: typeof payload.locale === 'string' && /^en(?:-[a-z]{2})?$/i.test(payload.locale) ? 'en' : 'th',
    member: {
      userId: user.id, name: typeof user.global_name === 'string' ? user.global_name : typeof user.username === 'string' ? user.username : 'member',
      roles: member.roles.filter(isSnowflake), permissions: BigInt(member.permissions), bot: user.bot === true,
    },
  }
}

export const isStaff = (member: Member, staffRoleId: string | null) =>
  (member.permissions & (p.ADMINISTRATOR | p.MANAGE_GUILD)) !== 0n || (!!staffRoleId && member.roles.includes(staffRoleId))

async function settingsFor(rt: Runtime, guildId: string): Promise<CommunitySettings | null> {
  return db.readCommunitySettings(rt.config, guildId).catch(() => null)
}

// ---------- Tickets ----------

export async function handleTicketButton(rt: Runtime, ctx: InteractionContext, customId: string, values?: unknown): Promise<string> {
  const parsed = parseTicketCustomId(customId)
  if (!parsed) return 'This button is no longer available.'
  if (ctx.member.bot) return 'Bots cannot use tickets.'
  const settings = await settingsFor(rt, ctx.guildId)
  if (!settings) return 'Prism could not load the ticket settings. Try again shortly.'
  const tickets = settings.tickets
  if (parsed.action === 'open') return openTicket(rt, ctx, settings)
  if (parsed.action === 'order') {
    const product = pickedProduct(tickets.products, values)
    return product ? openTicket(rt, ctx, settings, product) : 'This product is no longer available. Ask a server manager to republish the panel.'
  }
  const ticket = await db.readTicket(rt.config, ctx.guildId, parsed.ticketId).catch(() => null)
  if (!ticket || ticket.channelId !== ctx.channelId) return 'This ticket could not be found.'
  if (parsed.action === 'claim') {
    if (!isStaff(ctx.member, tickets.staffRoleId)) return 'Only the staff team can claim tickets.'
    if (!await db.claimTicket(rt.config, ctx.guildId, ticket.id, ctx.member.userId)) return ticket.status === 'closed' ? 'This ticket is already closed.' : 'Someone already claimed this ticket.'
    if (ctx.messageId && tickets.staffRoleId) {
      await done(await send(rt, `/channels/${ctx.channelId}/messages/${ctx.messageId}`, 'PATCH',
        ticketWelcomePayload({ ticketId: ticket.id, ownerId: ticket.ownerId, staffRoleId: tickets.staffRoleId, status: 'claimed', claimedBy: ctx.member.userId })))
    }
    await db.audit(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, 'ticket.claimed', { ticketId: ticket.id, targetId: ticket.ownerId }).catch(() => {})
    return 'You claimed this ticket.'
  }
  if (parsed.action === 'reopen') return reopenTicketChannel(rt, ctx, settings, ticket.id)
  if (ticket.ownerId !== ctx.member.userId && !isStaff(ctx.member, tickets.staffRoleId)) return 'Only the member who opened this ticket or the staff team can close it.'
  return closeTicketChannel(rt, ctx, settings, ticket.id)
}

export async function handleTicketCommand(rt: Runtime, ctx: InteractionContext, sub: string, value?: string | null): Promise<string> {
  if (sub === 'open') return handleTicketButton(rt, ctx, ticketOpenId)
  if (sub !== 'claim' && sub !== 'close' && sub !== 'transcript' && sub !== 'add' && sub !== 'remove')
    return 'Choose /ticket open, claim, close, transcript, add or remove.'
  if (ctx.member.bot) return 'Bots cannot use tickets.'
  const requestedId = sub === 'transcript' ? value?.trim() : undefined
  if (requestedId !== undefined && !isTicketId(requestedId)) return 'Enter a valid ticket number from History.'
  if (sub === 'transcript' || sub === 'add' || sub === 'remove') {
    const settings = await settingsFor(rt, ctx.guildId)
    if (!settings) return 'Prism could not load the ticket settings. Try again shortly.'
    if (!isStaff(ctx.member, settings.tickets.staffRoleId)) return 'Only the staff team can manage ticket guests or request transcripts.'
  }
  const find = requestedId
    ? db.readTicket(rt.config, ctx.guildId, requestedId)
    : db.ticketForChannel(rt.config, ctx.guildId, ctx.channelId)
  const ticket = await find.catch(() => undefined)
  if (ticket === undefined) return 'Prism could not load the ticket settings. Try again shortly.'
  if (!ticket) return requestedId ? 'This ticket could not be found.' : 'Use this command inside a ticket channel.'
  if (sub === 'transcript') {
    if (ticket.status !== 'closed' || !ticket.transcript) return 'This ticket has no saved transcript.'
    const { url } = signTranscriptLink(rt.origin, rt.config.sessionSecret, ctx.guildId, ticket.id, ctx.member.userId)
    return `[Open saved transcript](${url}) · Expires in 60 seconds. Use the same Discord account.`
  }
  if (sub === 'add' || sub === 'remove') {
    if (!isSnowflake(value)) return 'Choose a server member.'
    return changeTicketGuest(rt, ctx, ticket, sub, value)
  }
  return handleTicketButton(rt, { ...ctx, messageId: null }, ticketActionId(sub, ticket.id))
}

async function changeTicketGuest(rt: Runtime, ctx: InteractionContext, ticket: db.TicketRow, action: 'add' | 'remove', memberId: string) {
  if (ticket.status === 'closed') return 'This ticket is already closed.'
  if (memberId === ticket.ownerId || memberId === rt.botId) return 'Access for the ticket opener and Prism is managed by the ticket.'
  const channel = await body(await send(rt, `/channels/${ctx.channelId}`, 'GET'))
  if (!isRecord(channel) || channel.guild_id !== ctx.guildId || channel.type !== 0 || !Array.isArray(channel.permission_overwrites))
    return 'Prism could not confirm the ticket channel.'
  const overwrite = channel.permission_overwrites.find(item => isRecord(item) && item.id === memberId && item.type === 1)
  if (overwrite && (overwrite.allow !== ticketGuestPermissions || overwrite.deny !== '0'))
    return 'This member has a custom channel permission. Manage it in Discord.'
  if (action === 'add') {
    if (overwrite) return 'This member already has direct ticket access.'
    const member = await send(rt, `/guilds/${ctx.guildId}/members/${memberId}`, 'GET')
    if (!await done(member))
      return member?.status === 404 ? 'This member is not in the server.' : 'Prism could not confirm the server member. Try again shortly.'
  } else if (!overwrite) return 'This member has no direct ticket access.'

  const path = `/channels/${ctx.channelId}/permissions/${memberId}`
  const reason = `Prism ticket #${ticket.id} guest access`
  const added = action === 'add'
  if (!await done(await send(rt, path, added ? 'PUT' : 'DELETE', added ? { type: 1, allow: ticketGuestPermissions, deny: '0' } : undefined, reason)))
    return 'Discord did not let Prism change ticket access. Check Manage Roles in this channel.'
  if (added) {
    // Closing marks the row closed before Discord replaces the overwrites. Undo a grant that raced that transition.
    const current = await db.readTicket(rt.config, ctx.guildId, ticket.id).catch(() => undefined)
    if (!current || current.status === 'closed') {
      const rollback = await send(rt, path, 'DELETE', undefined, reason)
      if (!await done(rollback) && rollback?.status !== 404)
        return 'Prism could not confirm whether the access change was kept. Check channel permissions in Discord.'
      return current ? 'This ticket is already closed.' : 'Prism could not load the ticket settings. Try again shortly.'
    }
  }
  await db.audit(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, added ? 'ticket.guest_added' : 'ticket.guest_removed', { ticketId: ticket.id, targetId: memberId }).catch(() => {})
  return added ? 'Added direct access to this ticket.' : 'Removed direct access to this ticket. Role permissions still apply.'
}

// Staff reopen a closed ticket whose channel was kept: the owner sees it again and the transcript is refreshed on the next close.
async function reopenTicketChannel(rt: Runtime, ctx: InteractionContext, settings: CommunitySettings, ticketId: string) {
  const tickets = settings.tickets
  if (!isStaff(ctx.member, tickets.staffRoleId)) return 'Only the staff team can reopen tickets.'
  if (!tickets.staffRoleId) return 'Tickets are not set up in this server yet.'
  const ticket = await db.reopenTicket(rt.config, ctx.guildId, ticketId).catch(() => null)
  if (!ticket || !ticket.channelId) return 'This ticket cannot be reopened. It is already open, or its owner has another open ticket.'
  const restored = await done(await send(rt, `/channels/${ticket.channelId}`, 'PATCH', {
    name: `ticket-${ticketId}`,
    permission_overwrites: ticketOverwrites({ guildId: ctx.guildId, botId: rt.botId, ownerId: ticket.ownerId, staffRoleId: tickets.staffRoleId, closed: false }),
  }, `Prism ticket #${ticketId} reopened`))
  if (!restored) {
    // Put the ticket back to closed so the database matches what members can see.
    await db.closeTicket(rt.config, ctx.guildId, ticketId, ctx.member.userId).catch(() => {})
    return 'Discord did not let Prism reopen the channel. Check Prism’s Manage Channels and Manage Roles permissions.'
  }
  if (ctx.messageId) await done(await send(rt, `/channels/${ticket.channelId}/messages/${ctx.messageId}`, 'PATCH',
    ticketWelcomePayload({ ticketId, ownerId: ticket.ownerId, staffRoleId: tickets.staffRoleId, status: 'open', claimedBy: null })))
  await db.audit(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, 'ticket.reopened', { ticketId, targetId: ticket.ownerId }).catch(() => {})
  return 'Ticket reopened. The member can see the channel again.'
}

/** A rating button from the owner's DM. Works outside a server, so it takes the user ID instead of a server context. */
export async function handleTicketRating(rt: Runtime, customId: string, userId: string) {
  const rating = parseTicketRating(customId, userId, rt.config.sessionSecret)
  if (!rating) return 'This rating button is no longer available.'
  const saved = await db.rateTicket(rt.config, rating.guildId, rating.ticketId, userId, rating.score).catch(() => null)
  if (saved === null) return 'Prism could not save your rating. Try again shortly.'
  return saved ? `Thanks! You rated ticket #${rating.ticketId} ${'★'.repeat(rating.score)}.` : 'This ticket was already rated.'
}

async function openTicket(rt: Runtime, ctx: InteractionContext, settings: CommunitySettings, product?: TicketProduct) {
  const tickets = settings.tickets
  if (!tickets.enabled || !tickets.categoryId || !tickets.staffRoleId) return 'Tickets are not set up in this server yet.'
  const context = await readBotContext(rt, ctx.guildId).catch(() => null)
  if (!context) return 'Prism could not read this server. Try again shortly.'
  if ((context.botBits & ticketBotPermissions) !== ticketBotPermissions)
    return 'Prism needs View Channels, Send Messages, Read Message History, Manage Channels and Manage Roles to open tickets.'
  if (!context.roles.some(role => role.id === tickets.staffRoleId)) return 'The staff role for tickets no longer exists. Ask a server manager to update the ticket settings.'
  const category = await body(await send(rt, `/channels/${tickets.categoryId}`, 'GET'))
  if (!isRecord(category) || category.type !== 4 || category.guild_id !== ctx.guildId) return 'The ticket category no longer exists. Ask a server manager to update the ticket settings.'

  const ticketId = await db.reserveTicket(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId).catch(() => undefined)
  if (ticketId === undefined) return 'Prism could not open a ticket right now. Try again shortly.'
  if (ticketId === null) {
    const existing = await db.openTicketFor(rt.config, ctx.guildId, ctx.member.userId).catch(() => null)
    return existing?.channelId ? `You already have an open ticket: <#${existing.channelId}>` : 'Your ticket is being opened. Try again in a moment.'
  }
  const channel = await body(await send(rt, `/guilds/${ctx.guildId}/channels`, 'POST', {
    name: ticketChannelName(ctx.member.name, ticketId), type: 0, parent_id: tickets.categoryId,
    topic: `Ticket #${ticketId} · opened by <@${ctx.member.userId}>`,
    permission_overwrites: ticketOverwrites({ guildId: ctx.guildId, botId: rt.botId, ownerId: ctx.member.userId, staffRoleId: tickets.staffRoleId, closed: false }),
  }, `Prism ticket #${ticketId}`))
  if (!isRecord(channel) || !isSnowflake(channel.id)) {
    await db.discardTicket(rt.config, ticketId).catch(() => {})
    return 'Discord did not let Prism create the ticket channel. Check Prism’s permissions in the ticket category.'
  }
  await db.attachTicketChannel(rt.config, ticketId, channel.id)
  await done(await send(rt, `/channels/${channel.id}/messages`, 'POST',
    { ...ticketWelcomePayload({ ticketId, ownerId: ctx.member.userId, staffRoleId: tickets.staffRoleId, status: 'open', claimedBy: null }),
      nonce: nonceFor(ctx.guildId, 'ticket', ticketId), enforce_nonce: true }))
  if (product) await done(await send(rt, `/channels/${channel.id}/messages`, 'POST', orderPayload(ctx.member.userId, product)))
  await db.audit(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, 'ticket.opened', { ticketId, channelId: channel.id, ...(product && { product: product.name }) }).catch(() => {})
  return `Your ticket is open: <#${channel.id}>`
}

async function fetchMessages(rt: Runtime, channelId: string) {
  const pages: unknown[][] = []
  let before: string | null = null
  for (let page = 0; page < transcriptMessageLimit / 100; page++) {
    const rows = await body(await send(rt, `/channels/${channelId}/messages?limit=100${before ? `&before=${before}` : ''}`, 'GET'))
    if (!Array.isArray(rows)) return pages.length ? { pages, truncated: true } : null
    pages.push(rows)
    if (rows.length < 100) return { pages, truncated: false }
    const last: unknown = rows[rows.length - 1]
    before = isRecord(last) && isSnowflake(last.id) ? last.id : null
    if (!before) return { pages, truncated: true }
  }
  return { pages, truncated: true }
}

async function closeTicketChannel(rt: Runtime, ctx: InteractionContext, settings: CommunitySettings, ticketId: string) {
  const tickets = settings.tickets
  const ticket = await db.closeTicket(rt.config, ctx.guildId, ticketId, ctx.member.userId)
  if (!ticket || !ticket.channelId) return 'This ticket is already closed.'
  let saved = false
  if (tickets.transcripts) {
    const channel = await body(await send(rt, `/channels/${ticket.channelId}`, 'GET'))
    const messages = await fetchMessages(rt, ticket.channelId)
    if (messages) {
      const transcript = buildTranscript({
        ticketId, guildId: ctx.guildId, channelName: isRecord(channel) && typeof channel.name === 'string' ? channel.name.slice(0, 100) : 'ticket',
        ownerId: ticket.ownerId, closedBy: ctx.member.userId, openedAt: new Date(ticket.createdAt).toISOString(), closedAt: new Date().toISOString(),
      }, messages.pages, messages.truncated)
      saved = await db.saveTranscript(rt.config, ctx.guildId, transcript, tickets.transcriptDays).then(() => true, () => false)
    }
  }
  let removed = false
  if (tickets.deleteOnClose && saved) removed = await done(await send(rt, `/channels/${ticket.channelId}`, 'DELETE', undefined, `Prism ticket #${ticketId} closed`))
  let privateChannel = removed
  if (!removed && tickets.staffRoleId) {
    const response = await send(rt, `/channels/${ticket.channelId}`, 'PATCH', {
      name: `closed-ticket-${ticketId}`,
      permission_overwrites: ticketOverwrites({ guildId: ctx.guildId, botId: rt.botId, ownerId: ticket.ownerId, staffRoleId: tickets.staffRoleId, closed: true }),
    }, `Prism ticket #${ticketId} closed`)
    privateChannel = await done(response) || response?.status === 404
    if (response?.ok && ctx.messageId) await done(await send(rt, `/channels/${ticket.channelId}/messages/${ctx.messageId}`, 'PATCH',
      ticketWelcomePayload({ ticketId, ownerId: ticket.ownerId, staffRoleId: tickets.staffRoleId, status: 'closed', claimedBy: ticket.claimedBy })))
  }
  if (tickets.logChannelId) {
    await done(await send(rt, `/channels/${tickets.logChannelId}/messages`, 'POST', ticketLogPayload({
      ticketId, ownerId: ticket.ownerId, closedBy: ctx.member.userId, transcript: saved,
      dashboardUrl: new URL(`/dashboard/${ctx.guildId}?view=ticket-history&tab=closed`, rt.origin).toString(), nonce: nonceFor(ctx.guildId, 'ticket-close', ticketId),
    })))
  }
  await db.audit(rt.config, ctx.guildId, ctx.guildName, ctx.member.userId, 'ticket.closed',
    { ticketId, targetId: ticket.ownerId, transcript: saved, deleted: removed, privateChannel }).catch(() => {})
  // Ask the owner for a 1–5 rating by DM. Members who block DMs are simply not asked.
  const dm = await body(await send(rt, '/users/@me/channels', 'POST', { recipient_id: ticket.ownerId }))
  if (isRecord(dm) && isSnowflake(dm.id)) await done(await send(rt, `/channels/${dm.id}/messages`, 'POST', ticketRatingPayload({
    guildId: ctx.guildId, guildName: ctx.guildName, ticketId, ownerId: ticket.ownerId, secret: rt.config.sessionSecret,
    nonce: nonceFor(ctx.guildId, 'ticket-rate', ticketId),
  })))
  if (!privateChannel) return 'Ticket closed, but Prism could not make the channel private. Check the channel’s permissions in Discord.'
  if (tickets.transcripts && !saved) return 'Ticket closed, but Prism could not save the transcript. The channel was kept for the staff team.'
  return removed ? 'Ticket closed and the transcript was saved.' : 'Ticket closed. The channel is now visible only to the staff team.'
}

// ---------- Giveaways ----------

export async function handleGiveawayButton(rt: Runtime, ctx: InteractionContext, customId: string): Promise<string> {
  const id = giveawayPattern.exec(customId)?.[1]
  if (!id) return 'This giveaway is no longer available.'
  if (ctx.member.bot) return 'Bots cannot enter giveaways.'
  const giveaway = await db.readGiveaway(rt.config, ctx.guildId, id).catch(() => undefined)
  if (giveaway === undefined) return 'Prism could not reach the giveaway right now. Try again shortly.'
  if (!giveaway || giveaway.status !== 'running') return 'This giveaway has ended.'
  if (Date.parse(giveaway.endsAt) <= Date.now()) {
    await finishGiveaway(rt, ctx.guildId, id, 'end').catch(() => {})
    return 'This giveaway has ended.'
  }
  if (giveaway.requiredRoleId && !ctx.member.roles.includes(giveaway.requiredRoleId)) return `You need the <@&${giveaway.requiredRoleId}> role to enter.`
  const entry = await db.enterGiveaway(rt.config, ctx.guildId, id, ctx.member.userId).catch(() => null)
  if (!entry) return 'Prism could not record your entry. Try again shortly.'
  if (entry.status !== 'running' || entry.ended) return 'This giveaway has ended.'
  return entry.inserted ? 'You’re in! Good luck.' : 'You have already entered. Each member gets one entry.'
}

export async function finishGiveaway(rt: Runtime, guildId: string | null, giveawayId: string, mode: 'end' | 'reroll', actorId: string | null = null) {
  const giveaway = await db.drawGiveaway(rt.config, guildId, giveawayId, mode)
  if (!giveaway) return null
  if (giveaway.messageId) {
    await done(await send(rt, `/channels/${giveaway.channelId}/messages/${giveaway.messageId}`, 'PATCH', giveawayPayload(giveaway)))
  }
  const announcementPosted = await done(await send(rt, `/channels/${giveaway.channelId}/messages`, 'POST', {
    ...winnerAnnouncement(giveaway, giveaway.rounds, giveaway.guildId ?? guildId ?? ''),
    ...(giveaway.messageId ? { message_reference: { message_id: giveaway.messageId, fail_if_not_exists: false } } : {}),
  }))
  await db.audit(rt.config, giveaway.guildId ?? guildId!, '', actorId, mode === 'end' ? 'giveaway.ended' : 'giveaway.rerolled',
    { giveawayId, winners: giveaway.winnerIds.length, entries: giveaway.entries, announcementPosted }).catch(() => {})
  return { ...giveaway, announcementPosted }
}

export async function finishDueGiveaways(rt: Runtime) {
  const due = await db.dueGiveaways(rt.config)
  let ended = 0
  for (const id of due) if (await finishGiveaway(rt, null, id, 'end').catch(() => null)) ended++
  return ended
}

// ---------- Roles given by commands, autoresponders and level rewards ----------

export async function changeRoles(rt: Runtime, guildId: string, userId: string, add: string[], remove: string[], reason: string) {
  if (!add.length && !remove.length) return null
  const context = await readBotContext(rt, guildId).catch(() => null)
  if (!context) return 'Prism could not read the server roles.'
  if ((context.botBits & p.MANAGE_ROLES) === 0n) return 'Prism needs Manage Roles.'
  const issues = assignableRoleIssues({ roles: context.roles, roleIds: [...add, ...remove], guildId, botRoles: context.botRoles })
  const allowed = (id: string) => !issues.some(issue => issue.id === id)
  for (const roleId of add.filter(allowed)) await done(await send(rt, `/guilds/${guildId}/members/${userId}/roles/${roleId}`, 'PUT', undefined, reason))
  for (const roleId of remove.filter(allowed)) await done(await send(rt, `/guilds/${guildId}/members/${userId}/roles/${roleId}`, 'DELETE', undefined, reason))
  return issues.length ? 'Some roles cannot be given: ' + describeRoleIssues(issues) + '.' : null
}

// ---------- Commands ----------

export type CommandReply = { content: string; private: boolean; after?: () => Promise<void> }

export async function handleCommand(rt: Runtime, ctx: InteractionContext, name: string): Promise<CommandReply | null> {
  const settings = await settingsFor(rt, ctx.guildId)
  if (!settings) return null
  if (name === 'rank' || name === 'levels') {
    const locale = ctx.locale ?? 'th'
    if (!settings.levels.enabled && !settings.levels.voiceEnabled) return { content: levelCopy(locale, 'off'), private: true }
    const [rank, top] = await Promise.all([
      db.readRank(rt.config, ctx.guildId, ctx.member.userId),
      name === 'levels' ? db.readLevelTop(rt.config, ctx.guildId) : Promise.resolve([]),
    ]).catch(() => [undefined, undefined] as const)
    if (rank === undefined || top === undefined) return { content: levelCopy(locale, 'failed'), private: true }
    return { content: name === 'rank' ? rankText(locale, rank) : levelsText(locale, top, rank), private: true }
  }
  const command = settings.customCommands.find(item => item.name === name)
  if (!command) return null
  if (!canRunCustomCommand(command, ctx.channelId, ctx.member.roles)) {
    return { content: 'This command is restricted to specific channels or roles.', private: true }
  }
  const roleId = command.roleId
  return {
    ...(command.image
      ? { content: '', embeds: [{ description: command.response, color: parseInt((command.color ?? '#a78bfa').slice(1), 16), image: { url: command.image } }] }
      : { content: command.response }),
    private: command.private,
    after: roleId && !ctx.member.bot && !ctx.member.roles.includes(roleId)
      ? async () => {
        const problem = await changeRoles(rt, ctx.guildId, ctx.member.userId, [roleId], [], `Prism command /${name}`)
        if (problem) await db.audit(rt.config, ctx.guildId, ctx.guildName, null, 'rays.role_failed', { command: name, targetId: ctx.member.userId, reason: problem }).catch(() => {})
      } : undefined,
  }
}

// ---------- Message events from the Member Worker ----------

export type MessageEvent = {
  kind: 'message'; id: string; channelId: string; parentId: string | null; userId: string; roles: string[]; xp: boolean; triggerId: string | null
}

export function parseMessageEvent(value: unknown): MessageEvent | null {
  if (!isRecord(value) || value.kind !== 'message' || !isSnowflake(value.id) || !isSnowflake(value.channelId) || !isSnowflake(value.userId)
    || (value.parentId !== null && !isSnowflake(value.parentId)) || !Array.isArray(value.roles) || value.roles.length > 250
    || !value.roles.every(isSnowflake) || typeof value.xp !== 'boolean'
    || (value.triggerId !== null && (typeof value.triggerId !== 'string' || !/^[a-z0-9]{8}$/.test(value.triggerId)))) return null
  return {
    kind: 'message', id: value.id, channelId: value.channelId, parentId: value.parentId as string | null, userId: value.userId,
    roles: value.roles as string[], xp: value.xp, triggerId: value.triggerId as string | null,
  }
}

// What the worker needs to decide which messages to forward: the XP cooldown and autoresponder triggers.
export type MessageRules = { xpCooldownSeconds: number | null; triggers: {
  id: string; trigger: string; match: string; cooldownSeconds: number; channelIds: string[]
  ignoredChannelIds: string[]; requiredRoleIds: string[]; ignoredRoleIds: string[]
}[] }

export function messageRules(settings: CommunitySettings | null): MessageRules {
  return {
    xpCooldownSeconds: settings?.levels.enabled ? settings.levels.cooldownSeconds : null,
    // Switched-off rules never reach the worker, so their messages are not forwarded at all.
    triggers: (settings?.autoresponders ?? []).filter(rule => rule.enabled).map(({ id, trigger, match, cooldownSeconds, channelIds, ignoredChannelIds, requiredRoleIds, ignoredRoleIds }) =>
      ({ id, trigger, match, cooldownSeconds, channelIds, ignoredChannelIds, requiredRoleIds, ignoredRoleIds })),
  }
}

export async function handleMessageEvent(rt: Runtime, guildId: string, guildName: string, event: MessageEvent, settings: CommunitySettings) {
  const result: { xp?: number; levelUp?: number; replied?: boolean } = {}
  const levels = settings.levels
  if (event.xp && earnsXp(levels, event.channelId, event.parentId, event.roles)) {
    const awarded = await db.awardXp(rt.config, guildId, guildName, event.userId, rollXp(levels), levels.cooldownSeconds)
    if (awarded) {
      await bumpActivity(rt.config, guildId, 'message', [event.userId]).catch(() => console.error('Prism could not count a message for Spectrum.'))
      result.xp = awarded.xp
      const level = await applyLightLevel(rt, guildId, guildName, event, levels, awarded, event.channelId)
      if (level !== null) result.levelUp = level
    }
  }
  const rule = event.triggerId ? settings.autoresponders.find(item => item.id === event.triggerId) : undefined
  // The worker matched the text; the conditions are checked again here against the saved rule.
  if (rule && ruleApplies(rule, event.channelId, event.parentId, event.roles)) {
    if (rule.response) {
      result.replied = await done(await send(rt, `/channels/${event.channelId}/messages`, 'POST', {
        ...(rule.replyStyle === 'embed'
          ? { embeds: [{ ...(rule.embedTitle ? { title: rule.embedTitle } : {}), description: rule.response, color: parseInt(rule.embedColor.slice(1), 16) }] }
          : { content: rule.response }),
        allowed_mentions: { parse: [], replied_user: false },
        message_reference: { message_id: event.id, fail_if_not_exists: false },
        nonce: nonceFor(guildId, 'rays', rule.id, event.id), enforce_nonce: true,
      }))
    }
    if (rule.roleId && !event.roles.includes(rule.roleId)) {
      const problem = await changeRoles(rt, guildId, event.userId, [rule.roleId], [], 'Prism Rays autoresponder')
      if (problem) await db.audit(rt.config, guildId, guildName, null, 'rays.role_failed', { trigger: rule.id, targetId: event.userId, reason: problem }).catch(() => {})
    }
  }
  return result
}

// Keep voice and chat on the same role and announcement policy. Voice has no fallback
// destination because the guild may not permit posting into its voice channel chat.
export async function applyLightLevel(rt: Runtime, guildId: string, guildName: string,
  member: { userId: string; roles: string[] }, levels: LevelSettings, awarded: { xp: number; level: number }, fallbackChannelId: string | null) {
  const level = levelFromXp(awarded.xp)
  if (level <= awarded.level || !await db.raiseLevel(rt.config, guildId, member.userId, level)) return null
  const { add, remove } = rewardChanges(levels, level, member.roles)
  const problem = await changeRoles(rt, guildId, member.userId, add, remove, `Prism Light level ${level}`)
  if (problem) await db.audit(rt.config, guildId, guildName, null, 'levels.reward_failed', { targetId: member.userId, level, reason: problem }).catch(() => {})
  const channelId = levels.announceChannelId ?? fallbackChannelId
  if (levels.announce && channelId) {
    // The card shows the member's name and picture; one lookup per level-up, which is rare.
    const profile = levels.card.style !== 'text' ? await body(await send(rt, `/guilds/${guildId}/members/${member.userId}`, 'GET')) : null
    const event = {
      userId: member.userId, name: memberName(profile), level, xp: awarded.xp, server: guildName,
      avatar: avatarUrl(guildId, profile), rewardRoleIds: problem ? [] : add,
    }
    const picture = levels.card.style === 'image' ? levelImageUrl(rt.origin, rt.config.sessionSecret, {
      name: event.name, server: guildName, level, xp: awarded.xp, avatar: event.avatar ?? '', theme: levels.card.theme, color: levels.card.color, background: levels.card.background,
    }) : null
    const payload = levelUpPayload(levels.card, event, picture)
    await done(await send(rt, `/channels/${channelId}/messages`, 'POST', {
      ...payload, nonce: nonceFor(guildId, 'level', member.userId, String(level)), enforce_nonce: true,
    }))
  }
  return level
}
