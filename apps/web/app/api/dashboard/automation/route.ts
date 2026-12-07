import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { listVisibleGuildChannels } from '@/lib/notifications/discord'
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
const validate = (changes: unknown) => {
  const change = parseCommunityChange(changes)
  return change && (change.module === 'customCommands' || change.module === 'autoresponders') ? null : 'Check the highlighted fields and their limits.'
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'automation')
  if (auth instanceof Response) return auth
  const { config, bot, viewer, guildId } = auth
  try {
    const [context, channels, settings] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const defaults = defaultCommunity()
    return json({
      customCommands: settings?.customCommands ?? defaults.customCommands,
      autoresponders: settings?.autoresponders ?? defaults.autoresponders,
      databaseAvailable: settings !== undefined,
      roles: pickerRoles(context, guildId),
      channels: pickerChannels(channels, [0, 2, 4, 5, 13, 15]),
      permissions: { manageRoles: { you: context.owner || has(context.viewerBits, p.MANAGE_ROLES), prism: has(context.botBits, p.MANAGE_ROLES) } },
      relayConfigured: relayConfigured(),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 32_768, validate, 'automation')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes)
  if (!change || (change.module !== 'customCommands' && change.module !== 'autoresponders')) return fail(400, 'Check the highlighted fields and their limits.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const [context, channels] = await Promise.all([readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id)])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    const items: { roleId: string | null }[] = change.settings
    const roleIds = [...new Set(items.flatMap(item => item.roleId ? [item.roleId] : []))]
    if (roleIds.length) {
      if (!(context.owner || has(context.viewerBits, p.MANAGE_ROLES)) || !has(context.botBits, p.MANAGE_ROLES))
        return fail(403, 'Your account and Prism both need Manage Roles to give roles.')
      const issues = assignableRoleIssues({ roles: context.roles, roleIds, guildId, botRoles: context.botRoles,
        viewer: { roles: context.viewerRoles, owner: context.owner } })
      if (issues.length) return fail(403, 'Prism cannot give these roles: ' + describeRoleIssues(issues) + '.')
    }
    if (change.module === 'autoresponders' && !change.settings.every(rule => [...rule.channelIds, ...rule.ignoredChannelIds].every(id => channels.some(channel => channel.id === id))))
      return fail(403, 'One of the selected channels is not visible to you and Prism.')
    if (change.module === 'autoresponders') {
      // Role conditions only read a member's roles, so any existing role (not @everyone) may be used.
      const known = new Set(context.roles.filter(role => role.id !== guildId).map(role => role.id))
      if (!change.settings.every(rule => [...rule.requiredRoleIds, ...rule.ignoredRoleIds].every(id => known.has(id))))
        return fail(400, 'One of the selected roles no longer exists. Refresh and choose again.')
    }
    if (change.module === 'customCommands') {
      const allowedChannels = new Set(pickerChannels(channels, [0, 2, 5, 13]).map(channel => channel.id))
      const allowedRoles = new Set(context.roles.filter(role => role.id !== guildId).map(role => role.id))
      if (change.settings.some(command => command.access && (
        command.access.channels.some(id => !allowedChannels.has(id)) || command.access.roles.some(id => !allowedRoles.has(id))
      ))) return fail(403, 'One of the command access channels or roles is unavailable in this server.')
    }
    const stored = await db.readCommunitySettings(config, guildId)
    await db.saveCommunityModule(config, guildId, guildName, viewer.id, change)
    let notice: string | null = null
    if (change.module === 'customCommands') {
      notice = await syncGuildCommands(bot, guildId, desiredGuildCommands({ ...(stored ?? defaultCommunity()), customCommands: change.settings }))
        .catch(() => 'Saved, but Prism could not update the server’s commands. Save again to retry.')
    }
    return json({ settings: change.settings, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
