import { createHash, timingSafeEqual } from 'node:crypto'
import { notificationBaseConfig } from '@/lib/notifications/config'
import { drainNotifications } from '@/lib/notifications/drain'

export const runtime = 'nodejs'
export const maxDuration = 30
const headers = { 'Cache-Control': 'no-store' }

function digest(value: string) {
  return createHash('sha256').update(value).digest()
}

// Optional external scheduler entry point. The Member Worker's community tick runs the same job every minute.
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim()
  const auth = request.headers.get('authorization')
  if (!secret || !auth || !timingSafeEqual(digest(auth), digest(`Bearer ${secret}`))) return new Response(null, { status: 401, headers })
  const base = notificationBaseConfig()
  if (!base) return new Response(null, { status: 503, headers })
  try {
    return Response.json({ processed: await drainNotifications(base) }, { headers })
  } catch {
    return new Response(null, { status: 503, headers })
  }
}
