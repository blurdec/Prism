import { createHash, timingSafeEqual } from 'node:crypto'
import { notificationBaseConfig, notificationConfig, type NotificationConfig } from '@/lib/notifications/config'
import { drainTwitchDeliveries } from '@/lib/notifications/delivery'
import { retireTwitchDeliveries } from '@/lib/notifications/database'
import { retireExternalDeliveries } from '@/lib/notifications/external-database'
import { drainExternalDeliveries } from '@/lib/notifications/external-delivery'
import { pollYouTubeLives } from '@/lib/notifications/youtube'

export const runtime = 'nodejs'
export const maxDuration = 30
const headers = { 'Cache-Control': 'no-store' }

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

async function processTwitch(config: NotificationConfig) {
  const processed = await drainTwitchDeliveries(config, 8)
  await retireTwitchDeliveries(config)
  return processed
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  const auth = request.headers.get('authorization')
  if (!secret || !auth || !timingSafeEqual(digest(auth), digest(`Bearer ${secret}`))) return new Response(null, { status: 401, headers })
  const base = notificationBaseConfig()
  if (!base) return new Response(null, { status: 503, headers })
  const twitch = notificationConfig(base)

  const [twitchResult, pollResult] = await Promise.allSettled([
    twitch ? processTwitch(twitch) : 0,
    pollYouTubeLives(base),
  ])
  try {
    const external = await drainExternalDeliveries(base)
    await retireExternalDeliveries(base)
    if (twitchResult.status === 'rejected' || pollResult.status === 'rejected') return new Response(null, { status: 503, headers })
    return Response.json({ processed: twitchResult.value + external }, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
