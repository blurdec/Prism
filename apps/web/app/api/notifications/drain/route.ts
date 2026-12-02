import { createHash, timingSafeEqual } from 'node:crypto'
import { notificationConfig } from '@/lib/notifications/config'
import { drainTwitchDeliveries } from '@/lib/notifications/delivery'
import { retireTwitchDeliveries } from '@/lib/notifications/database'

export const runtime = 'nodejs'
export const maxDuration = 30
const headers = { 'Cache-Control': 'no-store' }

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  const auth = request.headers.get('authorization')
  if (!secret || !auth || !timingSafeEqual(digest(auth), digest(`Bearer ${secret}`))) return new Response(null, { status: 401, headers })
  const config = notificationConfig()
  if (!config) return new Response(null, { status: 503, headers })

  try {
    const processed = await drainTwitchDeliveries(config, 8)
    await retireTwitchDeliveries(config)
    return Response.json({ processed }, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
