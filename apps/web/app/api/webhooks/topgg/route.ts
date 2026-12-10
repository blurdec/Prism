import { timingSafeEqual } from 'node:crypto'
import { dashboardConfig } from '@/lib/dashboard/config'
import { recordVote } from '@/lib/growth/server'
import { readTopggVote } from '@/lib/growth/sources'

// top.gg vote webhook. Set the Webhook URL on top.gg to https://<site>/api/webhooks/topgg and its Authorization to the
// same random value as TOPGG_WEBHOOK_SECRET. A vote gives that member the /shards daily vote bonus for 12 hours.
export const runtime = 'nodejs'

export async function POST(request: Request) {
  const secret = process.env.TOPGG_WEBHOOK_SECRET?.trim()
  const given = request.headers.get('authorization') ?? ''
  if (!secret || secret.length < 16 || given.length !== secret.length || !timingSafeEqual(Buffer.from(given), Buffer.from(secret))) {
    return new Response(null, { status: 401 })
  }
  const text = await request.text().catch(() => '')
  if (text.length > 4096) return new Response(null, { status: 413 })
  let body: unknown = null
  try { body = JSON.parse(text) } catch { /* invalid JSON is rejected below */ }
  const vote = readTopggVote(body, process.env.DISCORD_APPLICATION_ID)
  const config = dashboardConfig()
  if (!vote) return new Response(null, { status: 400 })
  if (vote.test || !config) return new Response(null, { status: 204 })
  try {
    await recordVote(config, vote)
    return new Response(null, { status: 204 })
  } catch {
    // top.gg retries on a server error.
    return new Response(null, { status: 503 })
  }
}
