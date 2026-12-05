import type { NextRequest } from 'next/server'
import { parseSummaryRequest } from '@/lib/community/ai-summary'
import { summaryConfigured, summaryCooldown, writeSummary } from '@/lib/community/ai-summary-server'
import * as db from '@/lib/community/database'
import { database } from '@/lib/dashboard/database'
import { createSettingsRateLimiter } from '@/lib/dashboard/settings-request'
import { authorize, fail, json } from '@/lib/safety/request'

export const runtime = 'nodejs'
export const maxDuration = 30
const writes = createSettingsRateLimiter(3, 60_000, 1024)

// POST { guildId, changes: { locale } }: a weekly activity summary for Manage Server users. Aggregate counts only.
export async function POST(request: NextRequest) {
  const auth = await authorize(request, true, writes, 1024, changes => parseSummaryRequest(changes) ? null : 'Choose Thai or English.')
  if (auth instanceof Response) return auth
  if (auth.access !== 'admin') return fail(403, 'You need Manage Server to create a summary.')
  if (!summaryConfigured()) return json({ error: 'ai_unconfigured' }, 503)
  const { locale } = parseSummaryRequest(auth.changes)!
  const { config, guildId, guildName, viewer } = auth
  try {
    const wait = await summaryCooldown(database(config), guildId)
    if (wait !== null) return fail(429, `A summary was made in the last few minutes. Try again in ${Math.ceil(wait / 60)} min.`, wait)
  } catch {
    return fail(503, 'Could not read the activity data. Try again.')
  }
  try {
    const result = await writeSummary(config, guildId, locale)
    if (result.generated) await db.audit(config, guildId, guildName, viewer.id, 'ai.summary_generated', { model: result.model, locale }).catch(() => {})
    return json({ summary: result.text, generated: result.generated, signals: result.signals })
  } catch {
    return fail(502, 'The AI service did not return a summary. Try again shortly.')
  }
}
