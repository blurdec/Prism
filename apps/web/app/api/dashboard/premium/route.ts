import type { NextRequest } from 'next/server'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'
import { isRecord } from '@/lib/community/settings'
import { limitsFor } from '@/lib/premium/plans'
import { premiumStatus, startTrial } from '@/lib/premium/server'

// Prism Premium for one server: GET the status and limits; POST { action: 'trial' } starts the 30-day free trial
// once per server. Server managers only (Manage Server), because it applies to the whole server.
export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(5, 60_000, 1024)

export async function GET(request: NextRequest) {
  const auth = await authorize(request, false, reads)
  if (auth instanceof Response) return auth
  try {
    const status = await premiumStatus(auth.config, auth.guildId)
    return json({ ...status, limits: limitsFor(status.active) })
  } catch {
    return fail(502, 'Could not read this server’s Premium status. Try again.')
  }
}

export async function POST(request: NextRequest) {
  const valid = (changes: unknown) => isRecord(changes) && changes.action === 'trial' && Object.keys(changes).length === 1
  const auth = await authorize(request, true, writes, 1024, changes => valid(changes) ? null : 'Invalid request.')
  if (auth instanceof Response) return auth
  try {
    const started = await startTrial(auth.config, auth.guildId, auth.guildName, auth.viewer.id)
    if (!started) return fail(409, 'This server has already used its free trial.')
    return json({ ...started, limits: limitsFor(true) })
  } catch {
    return fail(502, 'Could not start the trial. Try again.')
  }
}
