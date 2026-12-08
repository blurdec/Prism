import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { memberModule, memberOption, memberQuery, memberSearchLimit, type MemberOption } from '@/lib/dashboard/members'
import { discordFetch } from '@/lib/notifications/discord'
import { authorize, fail, json } from '@/lib/safety/request'

export const runtime = 'nodejs'
export const maxDuration = 15
// The picker waits for a pause in typing, so one search per name is typical.
const reads = createSettingsRateLimiter(60, 60_000, 1024)

// Finds members of one server for the dashboard's member picker. Pages that Prism Managers can use pass their
// module, so a manager with that module can search; every other page needs Manage Server.
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams
  const staffModule = memberModule(params.get('module'))
  if (params.has('module') && !staffModule) return fail(400, 'Unknown dashboard page.')
  const query = memberQuery(params.get('query'))
  if (!query) return fail(400, 'Type part of a name, or paste a member ID.')
  const auth = await authorize(request, false, reads, 4096, undefined, staffModule ?? undefined)
  if (auth instanceof Response) return auth
  try {
    const path = query.kind === 'id'
      ? `/guilds/${auth.guildId}/members/${query.id}`
      : `/guilds/${auth.guildId}/members/search?${new URLSearchParams({ query: query.text, limit: String(memberSearchLimit) })}`
    const response = await discordFetch(auth.bot, path)
    if (response.status === 404) {
      await response.body?.cancel()
      return json({ members: [] })
    }
    if (response.status === 429) {
      await response.body?.cancel()
      return fail(429, 'Discord is busy. Wait a moment, then search again.', Number(response.headers.get('retry-after')) || 5)
    }
    if (!response.ok) {
      await response.body?.cancel()
      return fail(502, 'Discord didn’t answer the search. Paste the member ID instead.')
    }
    const body: unknown = await response.json()
    const list = query.kind === 'id' ? [body] : Array.isArray(body) ? body : []
    const members = list.map(memberOption).filter((member): member is MemberOption => !!member).slice(0, memberSearchLimit)
    return json({ members })
  } catch {
    return fail(502, 'Discord didn’t answer the search. Paste the member ID instead.')
  }
}
