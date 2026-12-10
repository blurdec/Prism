import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, discordFetch, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import * as db from '@/lib/community/database'
import { pickerChannels, pickerRoles } from '@/lib/community/request'
import { isRecord, parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { grantTimedRole, listTimedRoles, revokeTimedRole, upcomingBirthdays } from '@/lib/community/birthdays-server'
import type { Runtime } from '@/lib/community/runtime'
import { discordFailureResponse } from '@/lib/dashboard/discord'
import { isSnowflake } from '@/types/discord'

// Dashboard → Birthdays & timed roles: both module settings, the next birthdays, and the running timed roles.
export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)
const invalid = 'Check the channel, the message (up to 500 characters) and the colour.'

type Action = { action: 'grant'; userId: string; roleId: string; minutes: number } | { action: 'revoke'; userId: string; roleId: string }
function readAction(value: unknown): Action | null {
  if (!isRecord(value) || !isSnowflake(value.userId) || !isSnowflake(value.roleId)) return null
  if (value.action === 'revoke') return { action: 'revoke', userId: value.userId, roleId: value.roleId }
  const minutes = value.minutes
  return value.action === 'grant' && typeof minutes === 'number' && Number.isInteger(minutes) && minutes >= 60 && minutes <= 366 * 1440
    ? { action: 'grant', userId: value.userId, roleId: value.roleId, minutes } : null
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'community')
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, birthdays, timed] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined),
      upcomingBirthdays(config, guildId, 10).catch(() => null), listTimedRoles(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const resolved = settingsOrDefault(settings)
    return json({
      birthdays: resolved.birthdays, timedRoles: resolved.timedRoles,
      databaseAvailable: settings !== undefined && birthdays !== null && timed !== null,
      upcoming: birthdays?.upcoming ?? [], birthdayCount: birthdays?.total ?? 0, running: timed ?? [],
      channels: pickerChannels(channels, [0, 5]), roles: pickerRoles(context, guildId),
      manageRoles: { you: context.owner || has(context.viewerBits, p.MANAGE_ROLES), prism: has(context.botBits, p.MANAGE_ROLES) },
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const parse = (changes: unknown) => parseCommunityChange(changes, 'birthdays') ?? parseCommunityChange(changes, 'timedRoles')
  const auth = await authorize(request, true, writes, 8192, changes => parse(changes) ? null : invalid, 'community')
  if (auth instanceof Response) return auth
  const change = parse(auth.changes)
  if (!change || (change.module !== 'birthdays' && change.module !== 'timedRoles')) return fail(400, invalid)
  const { bot, guildId, viewer } = auth
  try {
    if (change.module === 'birthdays') {
      const settings = change.settings
      if (settings.enabled && settings.channelId && !await canUseNotificationChannel(bot, guildId, settings.channelId, viewer.id, true))
        return fail(403, 'Choose a birthday channel where you and Prism can view, send messages and embed links.')
      if (settings.roleId) {
        const context = await readGuildContext(bot, guildId, viewer.id)
        if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
        if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
          return fail(403, 'Your account and Prism both need Manage Roles to give a birthday role.')
        const issues = assignableRoleIssues({ roles: context.roles, roleIds: [settings.roleId], guildId, botRoles: context.botRoles, viewer: { roles: context.viewerRoles, owner: context.owner } })
        if (issues.length) return fail(403, 'Prism cannot give this role: ' + describeRoleIssues(issues) + '.')
      }
    }
    const warning = await saveToolModule(auth, change, true)
    return json({ settings: change.settings, notice: warning })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

// Give or take back a timed role from the dashboard. Same checks as /temprole.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => readAction(changes) ? null : 'Choose a member ID, a role and at least one hour.', 'community')
  if (auth instanceof Response) return auth
  const action = readAction(auth.changes)
  if (!action) return fail(400, 'Choose a member ID, a role and at least one hour.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
      return fail(403, 'Your account and Prism both need Manage Roles.')
    const issues = assignableRoleIssues({ roles: context.roles, roleIds: [action.roleId], guildId, botRoles: context.botRoles, viewer: { roles: context.viewerRoles, owner: context.owner } })
    if (issues.length) return fail(403, 'Prism cannot give this role: ' + describeRoleIssues(issues) + '.')
    const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
    const problem = action.action === 'grant'
      ? await grantTimedRole(rt, guildId, guildName, { userId: action.userId, roleId: action.roleId, minutes: action.minutes, grantedBy: viewer.id })
      : await revokeTimedRole(rt, guildId, action.userId, action.roleId)
    return problem ? fail(409, problem) : json({ saved: true })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
