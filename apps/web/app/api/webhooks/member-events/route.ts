import { recordInviteJoin } from '@/lib/dashboard/invite-tracking-server'
import { recordMemberActivity } from '@/lib/dashboard/member-activity'
import { createHash, timingSafeEqual } from 'node:crypto'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readSettingsRequest } from '@/lib/dashboard/settings-request'
import { readGreetings, recordGreetingDelivery } from '@/lib/greetings/database'
import { deliveryOutcome, greetingPayload } from '@/lib/greetings/template'
import { cardUrl } from '@/lib/greetings/card'
import { discordFetch } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { countRecentJoins, flaggedRecently, readSafetySettings, recordAudit } from '@/lib/safety/database'
import { handleJoin, handleSafetyEvent, type SafetyDeps, type SafetyOutcome } from '@/lib/safety/engine'
import { parseSafetyEvent } from '@/lib/safety/events'
import { forwardsLogEvents } from '@/lib/safety/engine'
import { memberRead } from '@/lib/dashboard/database'
import { readCommunitySettings } from '@/lib/community/database'
import { handleMessageEvent, messageRules, parseMessageEvent, type Runtime } from '@/lib/community/runtime'
import { readStickyRules, repostSticky } from '@/lib/community/sticky-server'
import { alertHoneypot, readHoneypot } from '@/lib/community/honeypot-server'
import { listAutoReacts, applyAutoReact } from '@/lib/community/auto-reacts-server'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { handleAuditEvent, handleReactionEvent, handleVoiceEvent, parseReactionEvent, parseVoiceEvent } from '@/lib/community/tools-runtime'
import { featureRules, parseAuditEvent } from '@/lib/community/tools'

export const runtime = 'nodejs'
export const maxDuration = 30

function hash(value: string) {
  return createHash('sha256').update(value).digest()
}

export async function POST(request: Request) {
  const config = dashboardConfig()
  const token = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !token || token.length < 32 || !discordBotToken) return new Response(null, { status: 503 })
  if (!timingSafeEqual(hash('Bearer ' + token), hash(request.headers.get('authorization') || '')))
    return new Response(null, { status: 401 })
  const parsed = await readSettingsRequest(request, 8192)
  if ('error' in parsed) return new Response(null, { status: parsed.error === 'request_too_large' ? 413 : 400 })
  const { guildId, changes: event } = parsed.body
  const bot = { discordBotId: config.clientId, discordBotToken }
  const deps = safetyDeps(config, bot, guildId, isRecord(event) && typeof event.server === 'string' ? event.server : '')

  // Every answer also carries the guild's message rules (Light XP cooldown and Rays triggers),
  // so the worker forwards only messages that can earn XP or match a trigger.
  const [community, sticky, autoReacts, honeypot] = await Promise.all([
    memberRead(config, () => readCommunitySettings(config, guildId)).catch(() => null),
    memberRead(config, () => readStickyRules(config, guildId)).catch(() => []),
    memberRead(config, () => listAutoReacts(config, guildId)).catch(() => []),
    memberRead(config, () => readHoneypot(config, guildId)).catch(() => null),
  ])
  const messages = {
    ...messageRules(community), ...(sticky.length ? { sticky } : {}),
    ...(honeypot?.enabled && honeypot.watchChannelId ? { honeypotChannelId: honeypot.watchChannelId } : {}),
    ...(autoReacts.length ? { autoReactChannelIds: autoReacts.map(rule => rule.channelId) } : {}),
  }
  const features = featureRules(community)
  const server = isRecord(event) && typeof event.server === 'string' ? event.server.slice(0, 100) : ''
  const runtime: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }

  // Wave 3: Chambers (voice), Starboard (reactions) and Anti-nuke (audit log entries).
  const voice = parseVoiceEvent(event)
  const reaction = voice ? null : parseReactionEvent(event)
  const audit = voice || reaction ? null : parseAuditEvent(event)
  if (voice || reaction || audit) {
    const [safety] = await Promise.all([
      memberRead(config, () => readSafetySettings(config, guildId)).catch(() => null),
      community ? (voice ? handleVoiceEvent(runtime, guildId, server, voice, community)
        : reaction ? handleReactionEvent(runtime, guildId, server, reaction, community)
        : handleAuditEvent(runtime, guildId, server, audit!, community)).catch(() => console.error('Prism could not process a ' + (voice ? 'voice' : reaction ? 'reaction' : 'audit log') + ' event.')) : null,
    ])
    return Response.json({ logEvents: forwardsLogEvents(safety), messages, features })
  }

  const messageEvent = parseMessageEvent(event)
  if (messageEvent) {
    const [safety] = await Promise.all([
      memberRead(config, () => readSafetySettings(config, guildId)).catch(() => null),
      honeypot?.enabled && honeypot.watchChannelId === messageEvent.channelId
        ? alertHoneypot(runtime, guildId, messageEvent).catch(() => console.error('Prism could not process a honeypot alert.')) : null,
      sticky.some(rule => rule.channelId === messageEvent.channelId)
        ? repostSticky(runtime, guildId, messageEvent.channelId, messageEvent.id).catch(() => console.error('Prism could not refresh a sticky message.')) : null,
      isRecord(event) && event.autoReact === true && messageEvent.parentId === null && autoReacts.some(rule => rule.channelId === messageEvent.channelId)
        ? applyAutoReact(runtime, guildId, messageEvent.channelId, messageEvent.id).catch(() => console.error('Prism could not apply an automatic reaction.')) : null,
      community ? handleMessageEvent(runtime, guildId, server, messageEvent, community).catch(() => console.error('Prism could not process a message event.')) : null,
    ])
    return Response.json({ logEvents: forwardsLogEvents(safety), messages, features })
  }

  // Log-only and follow-up events from the worker: server logs and delayed auto roles.
  const safetyEvent = parseSafetyEvent(event)
  if (safetyEvent) {
    const outcome = await handleSafetyEvent(deps, guildId, safetyEvent).catch(() => null)
    return outcome ? Response.json({ ...outcome, messages, features }) : new Response(null, { status: 502 })
  }

  if (!isRecord(event) || (event.kind !== 'join' && event.kind !== 'leave' && event.kind !== 'boost')
    || typeof event.id !== 'string' || !/^[a-z0-9:-]{1,96}$/.test(event.id)
    || !isSnowflake(event.userId) || typeof event.username !== 'string' || event.username.length > 100
    || typeof event.server !== 'string' || event.server.length > 100 || typeof event.bot !== 'boolean'
    || typeof event.count !== 'number' || !Number.isSafeInteger(event.count) || event.count < 0 || event.count > 2_147_483_647
    || typeof event.avatar !== 'string' || !/^https:\/\/cdn\.discordapp\.com\/(?:avatars|embed\/avatars)\/[a-zA-Z0-9_/.-]+$/.test(event.avatar))
    return new Response(null, { status: 400 })

  // A new boost only sends the boost thank-you; {count} is the server's boost count.
  if (event.kind === 'boost') {
    const member = { userId: event.userId, username: event.username, server: event.server, count: event.count, avatar: event.avatar }
    const rules = (await readGreetings(config, guildId, 'boost').catch(() => null))?.filter(rule => rule.enabled && rule.channelId)
    if (!rules) return Response.json({ logEvents: false, messages, features }, { status: 502 })
    const statuses = await Promise.all(rules.map(async rule => {
      const nonce = hash([guildId, 'boost', event.id].join(':')).toString('hex').slice(0, 24)
      const sent = await discordFetch(bot, '/channels/' + rule.channelId + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(greetingPayload(rule, member, nonce)),
      }).catch(() => null)
      const code = sent && !sent.ok ? await readCode(sent) : undefined
      await recordGreetingDelivery(config, guildId, 'boost', deliveryOutcome(sent?.status ?? 502, code)).catch(() => {})
      return sent?.status ?? 502
    }))
    const retryable = statuses.some(status => status >= 500 || status === 429)
    return Response.json({ logEvents: false, messages, features }, { status: retryable ? 502 : 200 })
  }

  const inviteTracking = event.kind === 'join' && !event.bot
    ? recordInviteJoin(config, bot, guildId, { id: event.id, memberId: event.userId })
      .catch(() => { console.error('Prism could not record an invite join.'); return null })
    : null
  const activity = { id: event.id, kind: event.kind, count: event.count } as const
  // Record the join before raid scoring so the join-burst count includes it.
  await recordMemberActivity(config, guildId, activity).catch(() => console.error('Prism could not record a member activity event.'))

  let outcome: SafetyOutcome = { logEvents: false }
  try {
    outcome = event.kind === 'join'
      ? await handleJoin(deps, guildId, { id: event.id, userId: event.userId, bot: event.bot, avatar: event.avatar, username: event.username })
      : await handleSafetyEvent(deps, guildId, { kind: 'leave', id: event.id, userId: event.userId, bot: event.bot })
  } catch {
    console.error('Prism could not run member safety checks.')
  }

  // The welcome can name the inviter, so wait for the invite match first.
  const invite = await inviteTracking
  const member = { userId: event.userId, username: event.username, server: event.server, count: event.count, avatar: event.avatar,
    inviterId: invite?.inviterId ?? null, invites: invite?.invites ?? null }
  try {
    const rules = await readGreetings(config, guildId, event.kind === 'leave' ? 'goodbye' : undefined)
    const active = rules.filter(rule => rule.enabled && (!event.bot || rule.includeBots)
      && (event.kind === 'leave' || (rule.kind !== 'goodbye' && rule.kind !== 'boost')))
    const results = await Promise.allSettled(active.map(async rule => {
      const finish = async (response: Response) => {
        const code = response.ok ? undefined : await readCode(response)
        await recordGreetingDelivery(config, guildId, rule.kind, deliveryOutcome(response.status, code))
          .catch(() => console.error('Prism could not record a greeting delivery result.'))
        return response.status
      }
      let channelId = rule.channelId
      if (rule.kind === 'welcome-dm') {
        const dm = await discordFetch(bot, '/users/@me/channels', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: member.userId }),
        })
        if (!dm.ok) return finish(dm)
        const channel: unknown = await dm.json()
        if (!isRecord(channel) || !isSnowflake(channel.id)) return 502
        channelId = channel.id
      }
      const nonce = hash([guildId, rule.kind, event.id].join(':')).toString('hex').slice(0, 24)
      const sent = await discordFetch(bot, '/channels/' + channelId + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(greetingPayload(rule, member, nonce, rule.card && (rule.kind === 'welcome' || rule.kind === 'goodbye')
          ? cardUrl(config.origin, config.sessionSecret, { kind: rule.kind, username: member.username, server: member.server, count: member.count, avatar: member.avatar, color: rule.color })
          : null)),
      })
      return finish(sent)
    }))
    // Closed DMs and removed channel permissions are terminal for the individual delivery.
    const retryable = results.some(item => item.status === 'rejected' || item.value >= 500 || item.value === 429)
    return Response.json({ ...outcome, messages, features }, { status: retryable ? 502 : 200 })
  } catch {
    return Response.json({ ...outcome, messages, features }, { status: 502 })
  } finally {
    await inviteTracking
  }
}

// Discord's JSON error code tells a closed DM (50007) apart from missing permissions (50001/50013).
async function readCode(response: Response): Promise<unknown> {
  const body: unknown = await response.json().catch(() => null)
  return isRecord(body) ? body.code : undefined
}

function safetyDeps(config: DashboardConfig, bot: { discordBotId: string; discordBotToken: string }, guildId: string, server: string): SafetyDeps {
  return {
    botId: bot.discordBotId,
    discord: (path, init) => discordFetch(bot, path, init),
    settings: id => readSafetySettings(config, id),
    recentJoins: (id, seconds) => countRecentJoins(config, id, seconds),
    flaggedRecently: (id, userId) => flaggedRecently(config, id, userId),
    record: (id, entry, retentionDays) => recordAudit(config, id, server.slice(0, 100) || guildId, entry, retentionDays),
    now: Date.now,
  }
}
