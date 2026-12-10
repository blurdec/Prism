import { createHash } from 'node:crypto'
import { isRecord } from '../notifications/template'
import { permissionBits as p } from '../discord/permissions'
import { highestRole, memberGuildPermissions, roleAbove, roleList, type HierarchyRole } from '../dashboard/role-hierarchy'
import { logMessagePayload, shouldLog, type LoggedEvent, type SafetyEvent } from './events'
import { scoreJoin, type JoinRisk } from './risk'
import { assignableRoleIssues, describeRoleIssues, isImmune } from './roles'
import { joinNickname, type JoinRoles, type SafetySettings } from './settings'

// Runs Wave 1 safety work for one relayed Discord event. Dependencies are injected so the
// permission, idempotency and empty-settings paths can be tested without Discord or PostgreSQL.
export type AuditEntry = { actorId: string | null; eventType: string; details: Record<string, unknown> }
export type SafetyDeps = {
  botId: string
  discord(path: string, init?: RequestInit): Promise<Response>
  settings(guildId: string): Promise<SafetySettings | null>
  recentJoins(guildId: string, seconds: number): Promise<number>
  flaggedRecently(guildId: string, userId: string): Promise<boolean>
  record(guildId: string, entry: AuditEntry, retentionDays?: number): Promise<void>
  now(): number
}

export type JoinEvent = { id: string; userId: string; bot: boolean; avatar: string; username?: string }
export type SafetyOutcome = { logEvents: boolean; followUp?: { kind: 'autorole'; userId: string; delaySeconds: number } }

export function nonceFor(...parts: string[]) {
  return createHash('sha256').update(parts.join(':')).digest('hex').slice(0, 24)
}

export function forwardsLogEvents(settings: SafetySettings | null) {
  const logs = settings?.serverLogs
  return !!logs?.channelId && (logs.events.messages || logs.events.roles || logs.events.channels || logs.events.voice)
}

async function json(response: Response): Promise<unknown> {
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
  return response.json().catch(() => null)
}

export type BotContext = { roles: HierarchyRole[]; botRoles: unknown[]; ownerId: unknown; botBits: bigint; botTop: HierarchyRole | undefined; incidents: Record<string, unknown> }

export async function readBotContext(deps: Pick<SafetyDeps, 'discord' | 'botId'>, guildId: string): Promise<BotContext | null> {
  const [guild, roleRows, bot] = await Promise.all([
    deps.discord('/guilds/' + guildId).then(json),
    deps.discord('/guilds/' + guildId + '/roles').then(json),
    deps.discord('/guilds/' + guildId + '/members/' + deps.botId).then(json),
  ])
  if (!isRecord(guild) || !Array.isArray(roleRows) || !isRecord(bot) || !Array.isArray(bot.roles)) return null
  const roles = roleList(roleRows)
  return {
    roles, botRoles: bot.roles, ownerId: guild.owner_id, botTop: highestRole(roles, bot.roles),
    botBits: memberGuildPermissions(roles, deps.botId, guild.owner_id, guildId, bot.roles),
    incidents: isRecord(guild.incidents_data) ? guild.incidents_data : {},
  }
}

function auditReason(text: string) {
  return { 'X-Audit-Log-Reason': encodeURIComponent(text) }
}

async function postLog(deps: SafetyDeps, guildId: string, settings: SafetySettings, event: LoggedEvent) {
  if (!shouldLog(settings.serverLogs, event)) return
  const response = await deps.discord('/channels/' + settings.serverLogs.channelId + '/messages', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(logMessagePayload(event, nonceFor(guildId, 'log', event.kind, event.id))),
  }).catch(() => null)
  await response?.body?.cancel().catch(() => {})
  // Only metadata is kept, and only for the configured retention period.
  const targetId = 'userId' in event ? event.userId : 'authorId' in event ? event.authorId : null
  await deps.record(guildId, {
    actorId: null, eventType: 'serverlog.' + event.kind,
    details: { targetId, channelId: 'channelId' in event ? event.channelId : null, status: response?.status ?? 0 },
  }, settings.serverLogs.retentionDays).catch(() => {})
}

export async function assignJoinRoles(deps: SafetyDeps, guildId: string, userId: string, joinRoles: JoinRoles) {
  const fail = (reason: string) => deps.record(guildId, { actorId: null, eventType: 'autorole.failed', details: { targetId: userId, reason } })
    .catch(() => {}).then(() => ({ ok: false as const, reason }))
  const context = await readBotContext(deps, guildId).catch(() => null)
  if (!context) return fail('Prism could not read the server roles. Check that Prism is still in the server.')
  if ((context.botBits & p.MANAGE_ROLES) === 0n) return fail('Prism needs the Manage Roles permission.')
  const issues = assignableRoleIssues({ roles: context.roles, roleIds: joinRoles.roleIds, guildId, botRoles: context.botRoles })
  const member = await deps.discord('/guilds/' + guildId + '/members/' + userId).then(json).catch(() => null)
  if (!isRecord(member) || !Array.isArray(member.roles)) return { ok: true as const, skipped: 'member-left' }
  // Adding a role to a member who has not accepted Membership Screening lets them skip the rules, so wait.
  // The Member Worker sends another autorole event once Discord reports the screening as passed.
  if (member.pending === true) return { ok: true as const, skipped: 'pending' }
  const roles: unknown[] = member.roles
  const pending = joinRoles.roleIds.filter(id => !roles.includes(id) && !issues.some(issue => issue.id === id))
  let failed = 0
  for (const roleId of pending) {
    const response = await deps.discord('/guilds/' + guildId + '/members/' + userId + '/roles/' + roleId, {
      method: 'PUT', headers: auditReason('Prism Refract auto role'),
    }).catch(() => null)
    await response?.body?.cancel().catch(() => {})
    if (!response?.ok) failed++
  }
  if (issues.length) return fail('Some roles cannot be assigned: ' + describeRoleIssues(issues) + '.')
  if (failed) return fail(`Discord rejected ${failed} of ${pending.length} role assignments.`)
  return { ok: true as const, assigned: pending.length }
}

async function applyRaidAction(deps: SafetyDeps, guildId: string, userId: string, settings: SafetySettings, context: BotContext | null) {
  const { action, timeoutMinutes } = settings.raidProtection
  if (action === 'log') return 'logged'
  if (!context) return 'failed: Prism could not read the server roles'
  const required = { timeout: p.MODERATE_MEMBERS, kick: p.KICK_MEMBERS, ban: p.BAN_MEMBERS }[action]
  if ((context.botBits & required) !== required) return 'failed: Prism lacks the ' + action + ' permission'
  const member = await deps.discord('/guilds/' + guildId + '/members/' + userId).then(json).catch(() => null)
  if (!isRecord(member) || !Array.isArray(member.roles)) return 'skipped: member already left'
  if (userId === context.ownerId || isImmune(member.roles, settings.immunityRoles.roleIds)) return 'skipped: protected member'
  if (!roleAbove(context.botTop, highestRole(context.roles, member.roles))) return 'failed: member is not below Prism’s highest role'
  const reason = auditReason('Prism raid protection: risk score above threshold')
  const path = '/guilds/' + guildId
  const response = await (action === 'kick' ? deps.discord(path + '/members/' + userId, { method: 'DELETE', headers: reason })
    : action === 'ban' ? deps.discord(path + '/bans/' + userId, { method: 'PUT', headers: { ...reason, 'Content-Type': 'application/json' }, body: JSON.stringify({ delete_message_seconds: 0 }) })
      : deps.discord(path + '/members/' + userId, { method: 'PATCH', headers: { ...reason, 'Content-Type': 'application/json' },
        body: JSON.stringify({ communication_disabled_until: new Date(deps.now() + timeoutMinutes * 60_000).toISOString() }) })).catch(() => null)
  await response?.body?.cancel().catch(() => {})
  return response?.ok ? 'applied' : 'failed: Discord returned ' + (response?.status ?? 'no response')
}

export function lockdownActive(incidents: Record<string, unknown>, now: number) {
  const until = incidents.invites_disabled_until
  return typeof until === 'string' && Date.parse(until) > now ? until : null
}

export async function setLockdown(deps: Pick<SafetyDeps, 'discord' | 'now'>, guildId: string, incidents: Record<string, unknown>, minutes: number | null) {
  const dms = typeof incidents.dms_disabled_until === 'string' && Date.parse(incidents.dms_disabled_until) > deps.now()
    ? incidents.dms_disabled_until : null
  const until = minutes === null ? null : new Date(deps.now() + minutes * 60_000).toISOString()
  // Send both fields so lifting the invite pause never clears a DM pause set in Discord.
  const response = await deps.discord('/guilds/' + guildId + '/incident-actions', {
    method: 'PUT', headers: { 'Content-Type': 'application/json', ...auditReason('Prism raid lockdown') },
    body: JSON.stringify({ invites_disabled_until: until, dms_disabled_until: dms }),
  })
  await response.body?.cancel().catch(() => {})
  return { ok: response.ok, status: response.status, until }
}

export async function handleJoin(deps: SafetyDeps, guildId: string, event: JoinEvent): Promise<SafetyOutcome> {
  const settings = await deps.settings(guildId)
  if (!settings) return { logEvents: false }
  const outcome: SafetyOutcome = { logEvents: forwardsLogEvents(settings) }
  await postLog(deps, guildId, settings, { kind: 'join', id: event.id, userId: event.userId, bot: event.bot })

  const raid = settings.raidProtection
  let risk: JoinRisk | null = null
  let removed = false
  if (raid.enabled && !event.bot) {
    const recentJoins = await deps.recentJoins(guildId, raid.burstSeconds).catch(() => 0)
    risk = scoreJoin({ userId: event.userId, avatarUrl: event.avatar, recentJoins, now: deps.now() }, raid)
    const flagged = risk.score >= raid.threshold
    const needsContext = (flagged && raid.action !== 'log') || (risk.burst && raid.autoLockdown)
    const context = needsContext ? await readBotContext(deps, guildId).catch(() => null) : null
    if (flagged) {
      const result = await applyRaidAction(deps, guildId, event.userId, settings, context)
      removed = result === 'applied' && (raid.action === 'kick' || raid.action === 'ban')
      await deps.record(guildId, { actorId: null, eventType: 'raid.flagged',
        details: { targetId: event.userId, score: risk.score, factors: risk.factors, action: raid.action, result } }).catch(() => {})
    }
    if (risk.burst && raid.autoLockdown && context && !lockdownActive(context.incidents, deps.now())) {
      const result = (context.botBits & p.MANAGE_GUILD) === 0n ? { ok: false, status: 403, until: null }
        : await setLockdown(deps, guildId, context.incidents, raid.lockdownMinutes).catch(() => ({ ok: false, status: 0, until: null }))
      await deps.record(guildId, { actorId: null, eventType: result.ok ? 'raid.lockdown' : 'raid.lockdown_failed',
        details: { source: 'auto', until: result.until, status: result.status } }).catch(() => {})
    }
  }

  const roles = settings.joinRoles
  const held = roles.holdFlagged && !!risk && risk.score >= raid.threshold
  // Nickname template (Auto roles page). Works without auto roles; skipped for bots and held or removed joins.
  if (roles.nickname && event.username && !event.bot && !held && !removed) {
    const nick = joinNickname(roles.nickname, event.username)
    if (nick) {
      const response = await deps.discord(`/guilds/${guildId}/members/${event.userId}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': 'Prism%20join%20nickname' }, body: JSON.stringify({ nick }),
      }).catch(() => null)
      await response?.body?.cancel().catch(() => {})
      if (!response?.ok) await deps.record(guildId, { actorId: null, eventType: 'joinroles.nickname_failed', details: { targetId: event.userId, status: response?.status ?? 0 } }).catch(() => {})
    }
  }
  if (roles.enabled && (!event.bot || roles.includeBots) && !held && !removed) {
    if (roles.delayMinutes === 0) await assignJoinRoles(deps, guildId, event.userId, roles)
    else outcome.followUp = { kind: 'autorole', userId: event.userId, delaySeconds: roles.delayMinutes * 60 }
  }
  return outcome
}

export async function handleSafetyEvent(deps: SafetyDeps, guildId: string, event: SafetyEvent | { kind: 'leave'; id: string; userId: string; bot: boolean }): Promise<SafetyOutcome> {
  const settings = await deps.settings(guildId)
  if (!settings) return { logEvents: false }
  if (event.kind === 'autorole') {
    const roles = settings.joinRoles
    // A held high-risk join stays held when the roles would arrive later (delay or Membership Screening).
    const held = roles.holdFlagged && await deps.flaggedRecently(guildId, event.userId).catch(() => true)
    if (roles.enabled && !held) await assignJoinRoles(deps, guildId, event.userId, roles)
  } else {
    // Prism's own messages and edits never enter the log.
    if ((event.kind === 'message-delete' || event.kind === 'message-edit') && event.authorId === deps.botId) return { logEvents: forwardsLogEvents(settings) }
    await postLog(deps, guildId, settings, event)
  }
  return { logEvents: forwardsLogEvents(settings) }
}
