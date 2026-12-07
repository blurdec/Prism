import type { NextRequest } from 'next/server'
import { parseInviteTrackingSetting } from '@/lib/dashboard/invite-tracking'
import { readDiscordInviteSnapshot, readInviteTracking, setInviteTracking } from '@/lib/dashboard/invite-tracking-server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { permissionBits as p } from '@/lib/discord/permissions'
import { authorize, fail, has, json, readGuildContext } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(6, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    return json(await readInviteTracking(auth.config, auth.guildId))
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not read invite tracking. Try again.')
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024,
    changes => parseInviteTrackingSetting(changes) === null ? 'Choose whether to track invites.' : null)
  if (auth instanceof Response) return auth
  const enabled = parseInviteTrackingSetting(auth.changes)
  if (enabled === null) return fail(400, 'Choose whether to track invites.')

  try {
    let snapshot = null
    if (enabled) {
      const context = await readGuildContext(auth.bot, auth.guildId, auth.viewer.id)
      if (!context || !has(context.botBits, p.MANAGE_GUILD)) return fail(403, 'Give Prism Manage Server in Discord to enable invite tracking.')
      const result = await readDiscordInviteSnapshot(auth.config, auth.bot, auth.guildId)
      if (!result.snapshot) {
        if (result.status === 429) return fail(429, 'Discord is limiting invite lookups. Try again shortly.')
        return fail(502, 'Prism could not read the invite counters from Discord. Try again.')
      }
      snapshot = result.snapshot
    }

    await setInviteTracking(auth.config, auth.guildId, enabled, snapshot)
    return json({ enabled })
  } catch {
    return fail(502, 'Could not save invite tracking. Try again.')
  }
}
