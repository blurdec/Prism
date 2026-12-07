import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { parseCaseFilters, parseWarnChange } from '@/lib/safety/cases'
import { defaultSafety } from '@/lib/safety/settings'
import { listCases, readSafetySettings } from '@/lib/safety/database'
import { issueWarning } from '@/lib/safety/warn-server'
import { authorize, fail, json } from '@/lib/safety/request'
import { readCommunitySettings } from '@/lib/community/database'
import { parseCommunityChange } from '@/lib/community/settings'
import { saveToolModule } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(40, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const filters = parseCaseFilters(request.nextUrl.searchParams)
  if (!filters) return fail(400, 'Check the member ID, moderator ID, case type, and page.')
  const auth = await authorize(request, false, reads, 4096, undefined, 'cases')
  if (auth instanceof Response) return auth
  try {
    const [{ cases, total }, community, safety] = await Promise.all([
      listCases(auth.config, auth.guildId, filters),
      readCommunitySettings(auth.config, auth.guildId).catch(() => undefined),
      readSafetySettings(auth.config, auth.guildId).catch(() => undefined),
    ])
    // commands: null when the setting could not be read, so the switch is not shown with a guessed state.
    const commands = community === undefined ? null : community?.modCommands.enabled ?? false
    // escalation: null when the setting could not be read, for the same reason.
    const escalation = safety === undefined ? null : safety?.warnEscalation ?? defaultSafety().warnEscalation
    return json({ cases, total, page: filters.page, pageSize: filters.pageSize, commands, escalation, canChangeCommands: auth.access === 'admin' })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(503, 'Could not read moderation cases. Try again.')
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
    const result = await issueWarning(config, bot, { guildId, guildName, actorId: viewer.id, ...warn, source: 'dashboard' })
    if (!result.ok) return fail(result.status, result.message)
    return json({ ok: true, notified: result.notified, escalation: result.escalation }, 201)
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
