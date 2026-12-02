import { after } from 'next/server'
import { notificationConfig } from '@/lib/notifications/config'
import { enqueueTwitchEvent, revokeTwitchSubscription } from '@/lib/notifications/database'
import { drainTwitchDeliveries } from '@/lib/notifications/delivery'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '@/lib/notifications/request-body'
import { verifyTwitchSignature } from '@/lib/notifications/signature'
import { isRecord, isTwitchLogin } from '@/lib/notifications/template'
import { isTwitchId, isTwitchSubscriptionId, twitchPendingVerification, twitchSubscriptionType, twitchSubscriptionVersion } from '@/lib/notifications/twitch'

export const runtime = 'nodejs'
export const maxDuration = 30
const headers = { 'Cache-Control': 'no-store' }

function response(status: number) {
  return new Response(null, { status, headers })
}

export async function POST(request: Request) {
  const config = notificationConfig()
  if (!config) return response(503)

  let bytes: Uint8Array
  try {
    bytes = await notificationRequestBytes(request, 32 * 1024)
  } catch (error) {
    return response(error instanceof NotificationBodyError ? error.status : 400)
  }

  const id = verifyTwitchSignature(request.headers, bytes, config.eventSubSecret)
  if (!id) return response(403)

  let payload: unknown
  try {
    payload = parseJsonBytes(bytes)
  } catch {
    return response(400)
  }
  if (!isRecord(payload) || !isRecord(payload.subscription)) return response(400)
  const { subscription } = payload
  if (subscription.type !== twitchSubscriptionType || subscription.version !== twitchSubscriptionVersion
    || !isTwitchSubscriptionId(subscription.id) || !isRecord(subscription.condition)
    || !isTwitchId(subscription.condition.broadcaster_user_id) || !isRecord(subscription.transport)
    || subscription.transport.method !== 'webhook' || subscription.transport.callback !== config.callback) return response(400)

  const broadcasterId = subscription.condition.broadcaster_user_id
  const kind = request.headers.get('twitch-eventsub-message-type')
  if (kind === 'webhook_callback_verification') {
    if (subscription.status !== twitchPendingVerification || typeof payload.challenge !== 'string'
      || !/^[!-~]{1,512}$/.test(payload.challenge) || payload.event !== undefined) return response(400)

    return new Response(payload.challenge, { status: 200, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8' } })
  }

  try {
    if (kind === 'revocation') {
      if (payload.event !== undefined || payload.challenge !== undefined || typeof subscription.status !== 'string'
        || !/^[a-z_]{1,64}$/.test(subscription.status) || subscription.status === 'enabled' || subscription.status === twitchPendingVerification) return response(400)
      await revokeTwitchSubscription(config, subscription.id, broadcasterId, subscription.status)
      return response(204)
    }

    if (kind !== 'notification' || payload.challenge !== undefined || subscription.status !== 'enabled'
      || !isRecord(payload.event)) return response(400)

    const event = payload.event
    if (event.broadcaster_user_id !== broadcasterId || !isTwitchId(event.id)
      || !isTwitchLogin(event.broadcaster_user_login) || typeof event.broadcaster_user_name !== 'string'
      || event.broadcaster_user_name.length < 1 || event.broadcaster_user_name.length > 64) return response(400)
    await enqueueTwitchEvent(config, {
      id, subscriptionId: subscription.id, broadcasterId, streamId: event.id,
      broadcasterLogin: event.broadcaster_user_login.toLowerCase(), broadcasterName: event.broadcaster_user_name,
    })

    after(async () => {
      await drainTwitchDeliveries(config).catch(() => {})
    })
    return response(204)
  } catch {
    // A durable enqueue failed. Twitch can retry the same message.
    return response(503)
  }
}
