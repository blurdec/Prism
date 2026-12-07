import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import { parseCommunityChange, staffModuleLabels, staffModules } from '@/lib/community/settings'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

// Staff management is for server admins only (Manage Server through Discord OAuth); no Manager role opens it.
export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  const { config, bot, guildId, viewer } = auth
  try {
    const [context, settings] = await Promise.all([readGuildContext(bot, guildId, viewer.id), db.readCommunitySettings(config, guildId).catch(() => undefined)])
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    return json({
      settings: settingsOrDefault(settings).staff, databaseAvailable: settings !== undefined,
      roles: context.roles.filter(role => role.id !== guildId && !role.managed).sort((a, b) => b.position - a.position).map(role => ({ id: role.id, name: role.name })),
      modules: staffModules.map(id => ({ id, label: staffModuleLabels[id] })),
      canEdit: context.owner || has(context.viewerBits, p.ADMINISTRATOR) || has(context.viewerBits, p.MANAGE_GUILD),
    })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 4096, changes => parseCommunityChange(changes, 'staff') ? null : 'Check the Manager roles and their modules.')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'staff')
  if (!change || change.module !== 'staff') return fail(400, 'Check the Manager roles and their modules.')
  const { bot, guildId, viewer, config, guildName } = auth
  try {
    const context = await readGuildContext(bot, guildId, viewer.id)
    if (!context) return fail(403, 'Prism can’t see this server. Add Prism (or re-add it if it was removed), then refresh.')
    if (!(context.owner || has(context.viewerBits, p.MANAGE_GUILD) || has(context.viewerBits, p.ADMINISTRATOR)))
      return fail(403, 'You need Manage Server to change Manager roles.')
    const roles = new Map(context.roles.map(role => [role.id, role]))
    if (!change.settings.managers.every(manager => manager.roleId !== guildId && roles.has(manager.roleId) && !roles.get(manager.roleId)!.managed))
      return fail(400, 'Choose existing roles other than @everyone and integration roles.')
    await saveToolModule(auth, change, false)
    await db.audit(config, guildId, guildName, viewer.id, 'staff.updated', { managers: change.settings.managers.length }).catch(() => {})
    return json({ settings: change.settings })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}
