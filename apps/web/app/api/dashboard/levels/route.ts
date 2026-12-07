import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { approvedGuildIds } from '@/lib/leaderboard/selection'
import { canUseNotificationChannel, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { assignableRoleIssues, describeRoleIssues } from '@/lib/safety/roles'
import * as db from '@/lib/community/database'
import { desiredGuildCommands, syncGuildCommands } from '@/lib/community/commands'
import { pickerChannels, pickerRoles, relayConfigured } from '@/lib/community/request'
import { defaultCommunity, parseCommunityChange } from '@/lib/community/settings'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'levels')
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  try {
    const [context, channels, settings, board] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined),
      db.readLevelBoard(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const published = approvedGuildIds(process.env.PRISM_PUBLIC_LEADERBOARD_GUILDS).includes(guildId)
    return json({
      settings: settings?.levels ?? defaultCommunity().levels,
      databaseAvailable: settings !== undefined && board !== null,
      roles: pickerRoles(context, guildId),
      channels: pickerChannels(channels, [0, 2, 4, 5, 13, 15]),
      permissions: { manageRoles: { you: context.owner || has(context.viewerBits, p.MANAGE_ROLES), prism: has(context.botBits, p.MANAGE_ROLES) } },
      board, published, relayConfigured: relayConfigured(),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096,
    changes => parseCommunityChange(changes, 'levels') ? null : 'Check the highlighted level settings and their limits.', 'levels')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'levels')
  if (!change || change.module !== 'levels') return fail(400, 'Check the highlighted level settings and their limits.')
  const { config, bot, guildId, guildName, viewer } = auth
  const levels = change.settings
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!levels.ignoredRoleIds.every(id => context.roles.some(role => role.id === id))) return fail(403, 'One of the ignored roles no longer exists.')
    if (levels.rewards.length) {
      if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
        return fail(403, 'Your account and Prism both need Manage Roles to give level rewards.')
      const issues = assignableRoleIssues({ roles: context.roles, roleIds: levels.rewards.map(reward => reward.roleId), guildId,
        botRoles: context.botRoles, viewer: { roles: context.viewerRoles, owner: context.owner } })
      if (issues.length) return fail(403, 'Prism cannot give these reward roles: ' + describeRoleIssues(issues) + '.')
    }
    if (levels.announce && levels.announceChannelId && !await canUseNotificationChannel(bot, guildId, levels.announceChannelId, viewer.id, false))
      return fail(403, 'Choose an announcement channel where you and Prism can view and send messages.')
    const stored = await db.readCommunitySettings(config, guildId)
    await db.saveCommunityModule(config, guildId, guildName, viewer.id, change)
    const notice = await syncGuildCommands(bot, guildId, desiredGuildCommands({ ...(stored ?? defaultCommunity()), levels }))
      .catch(() => 'Saved, but Prism could not update the /rank command. Save again to retry.')
    return json({ settings: levels, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
