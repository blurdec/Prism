import type { NextRequest } from 'next/server'
import { buildInviteInsights } from '@/lib/dashboard/insights'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { discordFetch } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(12, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth

  try {
    const response = await discordFetch(auth.bot, '/guilds/' + auth.guildId + '/invites')
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      if (response.status === 403 || response.status === 404) return fail(403, 'Add Prism to this server and grant it Manage Server in Discord to read invite counts.')
      if (response.status === 429) {
        const retry = Number(response.headers.get('retry-after'))
        return fail(429, 'Discord is limiting invite lookups. Try again shortly.', Number.isFinite(retry) && retry > 0 ? Math.ceil(retry) : undefined)
      }
      return fail(502, 'Could not read invites from Discord. Try again.')
    }

    const invites: unknown = await response.json().catch(() => null)
    if (!Array.isArray(invites)) return fail(502, 'Discord did not return a valid invite list. Try again.')
    if (invites.length && !invites.some(invite => invite && typeof invite.uses === 'number')) {
      return fail(403, 'Grant Prism Manage Server in Discord to read invite counts.')
    }
    return json(buildInviteInsights(invites))
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not read invites from Discord. Try again.')
  }
}
