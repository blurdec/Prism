import type { NextRequest } from 'next/server'
import { ticketRange } from '@/lib/dashboard/insights'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { readTicketInsights } from '@/lib/dashboard/ticket-insights'
import { authorize, fail, json } from '@/lib/safety/request'
import { discordFailureResponse } from '@/lib/dashboard/discord'

export const runtime = 'nodejs'

const reads = createSettingsRateLimiter(20, 60_000, 1024)

export async function GET(request: NextRequest) {
  const periods = request.nextUrl.searchParams.getAll('days')
  const days = periods.length > 1 ? null : ticketRange(periods[0] ?? null)
  if (!days) return fail(400, 'Choose a period of 7, 30 or 90 days.')
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    return json(await readTicketInsights(auth.config, auth.guildId, days))
  } catch (error) {
    return discordFailureResponse(error) ?? fail(502, 'Could not load ticket analytics. Try again.')
  }
}
