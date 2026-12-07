import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { discordFetch } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { authorize, fail, json } from '@/lib/safety/request'
import * as db from '@/lib/community/database'
import * as tdb from '@/lib/community/tools-db'
import { parseCommunityChange } from '@/lib/community/settings'
import { parseFacetAction } from '@/lib/community/tool-requests'
import { saveToolModule, settingsOrDefault } from '@/lib/community/tool-routes'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads, 4096, undefined, 'profiles')
  if (auth instanceof Response) return auth
  try {
    const [settings, holders] = await Promise.all([db.readCommunitySettings(auth.config, auth.guildId), tdb.facetCounts(auth.config, auth.guildId)])
    const all = settingsOrDefault(settings)
    return json({ settings: all.profiles, holders, lightEnabled: all.levels.enabled })
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not reach the profiles database. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 16_384,
    changes => parseCommunityChange(changes, 'profiles') ? null : 'Check the highlighted Facets and their limits.', 'profiles')
  if (auth instanceof Response) return auth
  const change = parseCommunityChange(auth.changes, 'profiles')
  if (!change || change.module !== 'profiles') return fail(400, 'Check the highlighted Facets and their limits.')
  try {
    const notice = await saveToolModule(auth, change, true)
    // Facets that were deleted are removed from every member.
    await tdb.pruneFacets(auth.config, auth.guildId, change.settings.facets.map(facet => facet.id))
    return json({ settings: change.settings, notice })
  } catch {
    return fail(502, 'Could not reach Discord or the settings database. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024,
    changes => parseFacetAction(changes) ? null : 'Choose a Facet and enter a member ID.', 'profiles')
  if (auth instanceof Response) return auth
  const action = parseFacetAction(auth.changes)
  if (!action) return fail(400, 'Choose a Facet and enter a member ID.')
  const { config, bot, guildId, guildName, viewer } = auth
  try {
    const settings = settingsOrDefault(await db.readCommunitySettings(config, guildId))
    if (!settings.profiles.facets.some(facet => facet.id === action.facetId)) return fail(404, 'That Facet no longer exists. Refresh the page.')
    if (action.action === 'award') {
      const member = await discordFetch(bot, `/guilds/${guildId}/members/${action.userId}`)
      const found: unknown = member.ok ? await member.json() : (await member.body?.cancel(), null)
      if (!isRecord(found)) return fail(404, 'That member is not in this server.')
    }
    const changed = await tdb.setFacet(config, guildId, guildName, viewer.id, action.userId, action.facetId, action.action === 'award')
    if (changed) await db.audit(config, guildId, guildName, viewer.id, action.action === 'award' ? 'facet.awarded' : 'facet.revoked',
      { targetId: action.userId, facetId: action.facetId }).catch(() => {})
    const holders = await tdb.facetCounts(config, guildId)
    return json({ changed, holders })
  } catch {
    return fail(502, 'Could not reach Discord or the profiles database. Try again.')
  }
}
