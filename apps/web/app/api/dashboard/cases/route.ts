import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { highestRole, roleAbove } from '@/lib/dashboard/role-hierarchy'
import { permissionBits as p } from '@/lib/discord/permissions'
import { discordFetch } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { parseCaseFilters, parseWarnChange } from '@/lib/safety/cases'
import { listCases, readSafetySettings, recordAudit } from '@/lib/safety/database'
import { nonceFor } from '@/lib/safety/engine'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { isImmune } from '@/lib/safety/roles'
import { readCommunitySettings } from '@/lib/community/database'
import { parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule } from '@/lib/community/tool-routes'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(40, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const filters = parseCaseFilters(request.nextUrl.searchParams)
  if (!filters) return fail(400, 'Check the member ID, moderator ID, case type, and page.')
  const auth = await authorize(request, false, reads, 4096, undefined, 'cases')
  if (auth instanceof Response) return auth
  try {
    const [{ cases, total }, community] = await Promise.all([
      listCases(auth.config, auth.guildId, filters),
      readCommunitySettings(auth.config, auth.guildId).catch(() => undefined),
    ])
    // commands: null when the setting could not be read, so the switch is not shown with a guessed state.
    const commands = community === undefined ? null : community?.modCommands.enabled ?? false
    return json({ cases, total, page: filters.page, pageSize: filters.pageSize, commands, canChangeCommands: auth.access === 'admin' })
  } catch {
    return fail(503, 'Could not read moderation cases. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 2048,
    changes => parseWarnChange(changes) ? null : 'Enter a member ID and a reason of up to 300 characters.', 'cases')
  if (auth instanceof Response) return auth
  const warn = parseWarnChange(auth.changes)
  if (!warn) return fail(400, 'Enter a member ID and a reason of up to 300 characters.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const [context, member] = await Promise.all([
      readGuildContext(bot, guildId, viewer.id),
      discordFetch(bot, '/guilds/' + guildId + '/members/' + warn.userId).then(response => response.ok ? response.json() : null),
    ])
    if (!context) return fail(403, 'Add Prism to this server, then refresh.')
    if (!context.owner && !has(context.viewerBits, p.MODERATE_MEMBERS)) return fail(403, 'You need the Timeout Members permission to warn members.')
    if (!isRecord(member) || !Array.isArray(member.roles)) return fail(404, 'That member is not in this server.')
    if (warn.userId === viewer.id || warn.userId === context.ownerId || warn.userId === bot.discordBotId)
      return fail(403, 'Choose another member. You cannot warn yourself, the server owner, or Prism.')
    if (!context.owner && !roleAbove(context.viewerTop, highestRole(context.roles, member.roles)))
      return fail(403, 'Choose a member below your highest role.')
    const settings = await readSafetySettings(config, guildId)
    if (isImmune(member.roles, settings?.immunityRoles.roleIds ?? [])) return fail(403, 'This member has a protected role.')

    let notified: boolean | null = null
    if (warn.notify) {
      const dm = await discordFetch(bot, '/users/@me/channels', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: warn.userId }),
      })
      const channel: unknown = dm.ok ? await dm.json() : null
      const sent = isRecord(channel) && typeof channel.id === 'string' ? await discordFetch(bot, '/channels/' + channel.id + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          allowed_mentions: { parse: [] }, nonce: nonceFor(guildId, 'warn', warn.userId, viewer.id, warn.reason), enforce_nonce: true,
          embeds: [{ title: 'You received a warning in ' + guildName.slice(0, 200), description: warn.reason, color: 0xf59e0b }],
        }),
      }) : null
      await sent?.body?.cancel().catch(() => {})
      notified = !!sent?.ok
    }
    await recordAudit(config, guildId, guildName, { actorId: viewer.id, eventType: 'moderation.warn',
      details: { targetId: warn.userId, reason: warn.reason, source: 'dashboard' } }, undefined, 120)
    return json({ ok: true, notified }, 201)
  } catch {
    return fail(502, 'Could not reach Discord or the case database. Check the case list before retrying.')
  }
}

// Turns /timeout, /kick and /ban on or off and registers or removes them in the server. Manage Server only.
export async function PUT(request: NextRequest) {
  const message = 'Choose whether moderation commands are on.'
  const auth = await authorize(request, true, writes, 1024, changes => parseCommunityChange(changes, 'modCommands') ? null : message, 'cases')
  if (auth instanceof Response) return auth
  if (auth.access !== 'admin') return fail(403, 'You need Manage Server to change slash commands.')
  const change = parseCommunityChange(auth.changes, 'modCommands')
  if (!change || change.module !== 'modCommands') return fail(400, message)
  try {
    const notice = await saveToolModule(auth, change, true)
    return json({ enabled: change.settings.enabled, notice })
  } catch {
    return fail(502, 'Could not save the setting. Try again.')
  }
}
