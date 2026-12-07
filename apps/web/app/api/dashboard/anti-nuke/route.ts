import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { canUseNotificationChannel, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import * as tdb from '@/lib/community/tools-db'
import { pickerChannels, relayConfigured } from '@/lib/community/request'
import { parseCommunityChange } from '@/lib/community/settings'
import { antiNukeLabels } from '@/lib/community/tools'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

// Anti-nuke is for the server owner and Administrators only; no Manager role opens it.
export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, channels, settings, triggers] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id), listVisibleGuildChannels(bot, guildId, viewer.id),
      db.readCommunitySettings(config, guildId).catch(() => undefined), tdb.recentNukeTriggers(config, guildId).catch(() => null),
    ])
    if (!context || !channels) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settingsOrDefault(settings).antiNuke, databaseAvailable: settings !== undefined && triggers !== null,
      triggers: (triggers ?? []).map(row => ({ createdAt: row.createdAt, actorId: row.details.actorId, action: row.details.action, count: row.details.count, mode: row.details.mode })),
      channels: pickerChannels(channels, [0, 5]), relayConfigured: relayConfigured(), labels: antiNukeLabels,
      roles: context.roles.filter(role => role.id !== guildId).sort((a, b) => b.position - a.position).map(role => ({ id: role.id, name: role.name })),
      canEdit: context.owner || has(context.viewerBits, p.ADMINISTRATOR),
      permissions: { viewAuditLog: has(context.botBits, p.VIEW_AUDIT_LOG), manageRoles: has(context.botBits, p.MANAGE_ROLES) },
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseCommunityChange(changes, 'antiNuke') ? null : 'Check the Anti-nuke settings and their limits.')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'antiNuke')
  if (!change || change.module !== 'antiNuke') return fail(400, 'Check the Anti-nuke settings and their limits.')
  const { bot, guildId, viewer, config, guildName } = auth
  const guard = change.settings
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!(context.owner || has(context.viewerBits, p.ADMINISTRATOR))) return fail(403, 'Only the server owner or an Administrator can change Anti-nuke.')
    if (!guard.trustedRoleIds.every(id => context.roles.some(role => role.id === id))) return fail(400, 'One of the trusted roles no longer exists.')
    if (guard.enabled) {
      if (!has(context.botBits, p.VIEW_AUDIT_LOG)) return fail(403, 'Prism needs View Audit Log to watch for destructive changes.')
      if (guard.mode === 'strip' && !has(context.botBits, p.MANAGE_ROLES)) return fail(403, 'Prism needs Manage Roles to remove dangerous roles.')
      if (!guard.logChannelId || !await canUseNotificationChannel(bot, guildId, guard.logChannelId, viewer.id, false))
        return fail(403, 'Choose an alert channel where you and Prism can view and send messages.')
    }
    await saveToolModule(auth, change, false)
    await db.audit(config, guildId, guildName, viewer.id, 'antinuke.updated', { enabled: guard.enabled, mode: guard.mode }).catch(() => {})
    return json({ settings: guard })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
