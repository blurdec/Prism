import { after } from 'next/server'
import { notificationBaseConfig } from '@/lib/notifications/config'
import { enqueueExternalEvent } from '@/lib/notifications/external-database'
import { drainExternalDeliveries } from '@/lib/notifications/external-delivery'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '@/lib/notifications/request-body'
import { parseTikTokRelay, verifyTikTokRelay } from '@/lib/notifications/tiktok-relay'

export const runtime = 'nodejs'
export const maxDuration = 30

function response(status: number) {
  return new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
}

export async function POST(request: Request) {
  const config = notificationBaseConfig()
  if (!config?.tiktokRelaySecret) return response(503)
  if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') return response(415)

  let event
  try {
    const bytes = await notificationRequestBytes(request, 16 * 1024)
    if (!verifyTikTokRelay(request.headers.get('x-prism-relay-signature'), bytes, config.tiktokRelaySecret)) return response(403)
    event = parseTikTokRelay(parseJsonBytes(bytes))
  } catch (error) {
    return response(error instanceof NotificationBodyError ? error.status : 400)
  }
  if (!event) return response(400)

  try {
    await enqueueExternalEvent(config, event)
    after(async () => {
      await drainExternalDeliveries(config).catch(() => {})
    })
    return response(204)
  } catch {
    return response(503)
  }
}
