import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { syncAutoModExemptRoles } from '@/lib/discord/automod'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { readRecentAudit, readSafetySettings, recordAudit, saveSafetyModule } from '@/lib/safety/database'
import { lockdownActive, setLockdown } from '@/lib/safety/engine'
import { authorize, fail, has, json, readGuildContext, type Authorized, type GuildContext } from '@/lib/safety/request'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import { defaultSafety, parseSafetyChange, safetyLimits, safetyProblem, type SafetySettings } from '@/lib/safety/settings'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

type LockdownChange = { module: 'lockdown'; enabled: boolean; minutes: number }

function parseLockdown(value: unknown): LockdownChange | null {
  if (!isRecord(value) || value.module !== 'lockdown' || typeof value.enabled !== 'boolean' || Object.keys(value).length !== 3) return null
  const [min, max] = safetyLimits.lockdownMinutes
  const minutes = value.minutes
  return typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= min && minutes <= max
    ? { module: 'lockdown', enabled: value.enabled, minutes } : null
}

function permissionSummary(context: GuildContext) {
  const both = (bit: bigint) => ({ you: context.owner || has(context.viewerBits, bit), prism: has(context.botBits, bit) })
  return {
    manageRoles: both(p.MANAGE_ROLES), manageGuild: both(p.MANAGE_GUILD), moderate: both(p.MODERATE_MEMBERS),
    kick: both(p.KICK_MEMBERS), ban: both(p.BAN_MEMBERS),
  }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  try {
    const [context, channels, settings, recent] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      readSafetySettings(config, guildId).catch(() => undefined),
      readRecentAudit(config, guildId, ['serverlog.', 'raid.', 'autorole.'], 40).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settings ?? defaultSafety(),
      databaseAvailable: settings !== undefined,
      roles: context.roles.filter(role => role.id !== guildId).sort((a, b) => b.position - a.position).map(role => ({
        id: role.id, name: role.name, managed: role.managed,
        assignIssue: assignableRoleIssues({ roles: context.roles, roleIds: [role.id], guildId, botRoles: context.botRoles,
          viewer: { roles: context.viewerRoles, owner: context.owner } })[0]?.issue ?? null,
      })),
      channels: channels.filter(channel => channel.type === 0 || channel.type === 5 || channel.type === 4 || channel.type === 2)
        .map(({ id, name, type }) => ({ id, name, type })),
      permissions: permissionSummary(context),
      lockdownUntil: lockdownActive(context.incidents, Date.now()),
      relayConfigured: (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32,
      recent: recent ?? null,
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

async function validate(auth: Authorized, context: GuildContext, change: NonNullable<ReturnType<typeof parseSafetyChange>>) {
  const { bot, guildId, viewer } = auth
  const roleExists = (id: string) => context.roles.some(role => role.id === id && role.id !== guildId)
  if (change.module === 'serverLogs') {
    const logs = change.settings as SafetySettings['serverLogs']
    if (!logs.ignoredRoleIds.every(roleExists)) return 'One of the ignored roles no longer exists.'
    if (logs.channelId && !await canUseNotificationChannel(bot, guildId, logs.channelId, viewer.id, true, true))
      return 'Choose a log channel where you and Prism can view, send messages, and embed links.'
    return null
  }
  if (change.module === 'joinRoles') {
    const roles = change.settings as SafetySettings['joinRoles']
    if (!roles.enabled && !roles.roleIds.length) return null
    if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
      return 'Your account and Prism both need Manage Roles.'
    const issues = assignableRoleIssues({ roles: context.roles, roleIds: roles.roleIds, guildId, botRoles: context.botRoles,
      viewer: { roles: context.viewerRoles, owner: context.owner } })
    return issues.length ? 'Prism cannot assign these roles: ' + describeRoleIssues(issues) + '.' : null
  }
  if (change.module === 'immunityRoles') {
    const roles = change.settings as SafetySettings['immunityRoles']
    return roles.roleIds.every(roleExists) ? null : 'One of the protected roles no longer exists.'
  }
  if (change.module === 'warnEscalation') {
    const escalation = change.settings as SafetySettings['warnEscalation']
    if (!escalation.enabled) return null
    if (!(context.owner || has(context.viewerBits, p.MANAGE_GUILD))) return 'You need Manage Server to change automatic punishments.'
    const bit = { timeout: p.MODERATE_MEMBERS, kick: p.KICK_MEMBERS, ban: p.BAN_MEMBERS }[escalation.action]
    return has(context.botBits, bit) ? null : `Prism needs permission to ${escalation.action} members.`
  }
  const raid = change.settings as SafetySettings['raidProtection']
  if (!raid.enabled) return null
  if (raid.action !== 'log') {
    const bit = { timeout: p.MODERATE_MEMBERS, kick: p.KICK_MEMBERS, ban: p.BAN_MEMBERS }[raid.action]
    if (!(context.owner || has(context.viewerBits, bit)) || !has(context.botBits, bit))
      return `Your account and Prism both need permission to ${raid.action} members.`
  }
  if (raid.autoLockdown && !has(context.botBits, p.MANAGE_GUILD)) return 'Prism needs Manage Server to pause invites during a lockdown.'
  return null
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseLockdown(changes) || parseSafetyChange(changes) ? null : safetyProblem(changes))
  if (auth instanceof Response) return auth
  const lockdown = parseLockdown(auth.changes)
  const change = lockdown ? null : parseSafetyChange(auth.changes)
  if (!lockdown && !change) return fail(400, safetyProblem(auth.changes))
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (lockdown) {
      if (!(context.owner || has(context.viewerBits, p.MANAGE_GUILD)) || !has(context.botBits, p.MANAGE_GUILD))
        return fail(403, 'Your account and Prism both need Manage Server to pause invites.')
      const result = await setLockdown({ discord: (path, init) => discordFetch(bot, path, init), now: Date.now }, guildId,
        context.incidents, lockdown.enabled ? lockdown.minutes : null)
      if (!result.ok) return fail(result.status === 429 ? 429 : 502, 'Discord did not confirm the lockdown change. Refresh before retrying.')
      await recordAudit(config, guildId, guildName, { actorId: viewer.id, eventType: lockdown.enabled ? 'raid.lockdown' : 'raid.lockdown_lifted',
        details: { source: 'dashboard', until: result.until } }).catch(() => {})
      return json({ lockdownUntil: result.until })
    }
    const problem = await validate(auth, context, change!)
    if (problem) return fail(403, problem)
    await saveSafetyModule(config, guildId, guildName, viewer.id, change!.module, change!.settings)
    let autoMod: string | null = null
    if (change!.module === 'immunityRoles') {
      const roleIds = (change!.settings as SafetySettings['immunityRoles']).roleIds
      autoMod = await syncAutoModExemptRoles(bot, guildId, viewer.id, roleIds)
        .then(count => count ? `Updated ${count} Prism AutoMod rule${count === 1 ? '' : 's'}.` : null)
        .catch(() => 'Saved, but Prism could not update its AutoMod rules. Give Prism Manage Server, then save again.')
    }
    return json({ settings: change!.settings, notice: autoMod })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
