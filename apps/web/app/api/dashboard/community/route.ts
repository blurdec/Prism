import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext, type GuildContext } from '@/lib/safety/request'
import { isSnowflake } from '@/types/discord'
import * as db from '@/lib/community/database'
import { readRecentAudit } from '@/lib/safety/database'
import { pickerChannels, pickerRoles } from '@/lib/community/request'
import { eventPayload, giveawayPayload, parseCommunityPost, pollPayload, postNonce } from '@/lib/community/posts'
import { finishGiveaway } from '@/lib/community/runtime'
import { isRecord } from '@/lib/community/settings'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

const eventBits = p.MANAGE_EVENTS | p.CREATE_EVENTS
const either = (bits: bigint, mask: bigint) => (bits & mask) !== 0n

function permissions(context: GuildContext) {
  const you = (bit: bigint) => context.owner || has(context.viewerBits, bit)
  return {
    events: { you: context.owner || either(context.viewerBits, eventBits), prism: either(context.botBits, eventBits) },
    polls: { you: you(p.SEND_POLLS), prism: has(context.botBits, p.SEND_POLLS) },
    giveaways: { you: you(p.MANAGE_GUILD), prism: has(context.botBits, p.SEND_MESSAGES) },
  }
}

async function readJson(response: Response): Promise<unknown> {
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
  return response.json().catch(() => null)
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'community')
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  try {
    const [context, channels, events, giveaways, polls] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      discordFetch(bot, `/guilds/${guildId}/scheduled-events?with_user_count=true`).then(readJson).catch(() => null),
      db.listGiveaways(config, guildId).catch(() => null),
      readRecentAudit(config, guildId, ['community.poll'], 10).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      channels: pickerChannels(channels, [0, 5]),
      voiceChannels: pickerChannels(channels, [2, 13]),
      roles: pickerRoles(context, guildId).map(({ id, name }) => ({ id, name })),
      permissions: permissions(context),
      events: Array.isArray(events) ? events.filter(isRecord).slice(0, 25).map(event => ({
        id: String(event.id), name: String(event.name ?? '').slice(0, 100), startsAt: String(event.scheduled_start_time ?? ''),
        status: Number(event.status ?? 0), interested: typeof event.user_count === 'number' ? event.user_count : null,
        location: isRecord(event.entity_metadata) && typeof event.entity_metadata.location === 'string' ? event.entity_metadata.location : null,
        channelId: isSnowflake(event.channel_id) ? event.channel_id : null,
      })) : null,
      giveaways,
      polls: polls?.filter(row => row.details.state === 'posted').map(row => ({
        id: row.id, question: String(row.details.question ?? ''), channelId: String(row.details.channelId ?? ''),
        messageId: String(row.details.messageId ?? ''), createdAt: row.createdAt,
      })) ?? null,
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the database. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseCommunityPost(changes) ? null : 'Check the highlighted fields and their limits.', 'community')
  if (auth instanceof Response) return auth
  const post = parseCommunityPost(auth.changes)
  if (!post) return fail(400, 'Check the highlighted fields and their limits.')
  const { config, bot, guildId, guildName, viewer } = auth
  const runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path: string, init?: RequestInit) => discordFetch(bot, path, init) }
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const allowed = permissions(context)

    if ('giveawayId' in post) {
      const giveaway = await db.readGiveaway(config, guildId, post.giveawayId)
      if (!giveaway) return fail(404, 'This giveaway no longer exists.')
      if (post.kind === 'giveaway-cancel') {
        const cancelled = await db.cancelGiveaway(config, guildId, post.giveawayId)
        if (!cancelled) return fail(409, 'Only a running giveaway can be cancelled.')
        if (cancelled.messageId) {
          const edited = await discordFetch(bot, `/channels/${cancelled.channelId}/messages/${cancelled.messageId}`, {
            method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(giveawayPayload(cancelled)),
          })
          await edited.body?.cancel().catch(() => {})
        }
        await db.audit(config, guildId, guildName, viewer.id, 'giveaway.cancelled', { giveawayId: post.giveawayId }).catch(() => {})
        return json({ giveaway: cancelled })
      }
      const finished = await finishGiveaway(runtime, guildId, post.giveawayId, post.kind === 'giveaway-end' ? 'end' : 'reroll', viewer.id)
      if (!finished) return fail(409, post.kind === 'giveaway-end' ? 'This giveaway has already ended.' : 'Reroll requires an ended giveaway with eligible replacement entrants.')
      return json({ giveaway: finished })
    }

    if (post.kind === 'event') {
      if (!allowed.events.you || !allowed.events.prism) return fail(403, 'Your account and Prism both need Create Events or Manage Events.')
      if (post.channelId) {
        const channels = await listVisibleGuildChannels(bot, guildId, viewer.id)
        if (!channels?.some(channel => channel.id === post.channelId && (channel.type === 2 || channel.type === 13)))
          return fail(403, 'Choose a voice or stage channel that you and Prism can see.')
      }
      const claim = await db.claimRequest(config, guildId, guildName, viewer.id, 'community.event', post.requestId)
      if (!claim) return fail(409, 'This event was already created.')
      const response = await discordFetch(bot, `/guilds/${guildId}/scheduled-events`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': encodeURIComponent('Prism dashboard event') },
        body: JSON.stringify(eventPayload(post)),
      })
      const created = await readJson(response)
      if (!isRecord(created) || !isSnowflake(created.id)) {
        await db.finishRequest(config, claim, null).catch(() => {})
        return fail(response.status === 429 ? 429 : 502, 'Discord did not create the event. Check the time and Prism’s permissions.')
      }
      await db.finishRequest(config, claim, { state: 'posted', eventId: created.id, name: post.name, startsAt: post.startsAt }).catch(() => {})
      return json({ eventId: created.id })
    }

    if (!await canUseNotificationChannel(bot, guildId, post.channelId, viewer.id, false))
      return fail(403, 'Choose a channel where you and Prism can view and send messages.')

    if (post.kind === 'poll') {
      if (!allowed.polls.you || !allowed.polls.prism) return fail(403, 'Your account and Prism both need Create Polls.')
      const claim = await db.claimRequest(config, guildId, guildName, viewer.id, 'community.poll', post.requestId)
      if (!claim) return fail(409, 'This poll was already posted.')
      const response = await discordFetch(bot, `/channels/${post.channelId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(pollPayload(post, postNonce(guildId, 'poll', post.requestId))),
      })
      const message = await readJson(response)
      if (!isRecord(message) || !isSnowflake(message.id)) {
        await db.finishRequest(config, claim, null).catch(() => {})
        return fail(response.status === 429 ? 429 : 502, 'Discord did not post the poll. Check Prism’s permissions in that channel.')
      }
      await db.finishRequest(config, claim, { state: 'posted', messageId: message.id, channelId: post.channelId, question: post.question }).catch(() => {})
      return json({ messageId: message.id })
    }

    if (!allowed.giveaways.you) return fail(403, 'You need Manage Server to run giveaways.')
    if (post.requiredRoleId && !context.roles.some(role => role.id === post.requiredRoleId && role.id !== guildId))
      return fail(403, 'The required role no longer exists.')
    const giveaway = await db.createGiveaway(config, guildId, guildName, viewer.id, post)
    if (!giveaway) return fail(409, 'This giveaway was already created.')
    const response = await discordFetch(bot, `/channels/${post.channelId}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...giveawayPayload(giveaway), nonce: postNonce(guildId, 'giveaway-start', giveaway.id), enforce_nonce: true }),
    })
    const message = await readJson(response)
    if (!isRecord(message) || !isSnowflake(message.id)) {
      await db.setGiveawayMessage(config, giveaway.id, null).catch(() => {})
      return fail(response.status === 429 ? 429 : 502, 'Discord did not post the giveaway. Check Prism’s permissions in that channel.')
    }
    await db.setGiveawayMessage(config, giveaway.id, message.id)
    await db.audit(config, guildId, guildName, viewer.id, 'giveaway.started', { giveawayId: giveaway.id, channelId: post.channelId }).catch(() => {})
    return json({ giveaway: { ...giveaway, messageId: message.id } })
  } catch {
    return fail(502, 'Could not reach Discord or the database. Try again.')
  }
}
