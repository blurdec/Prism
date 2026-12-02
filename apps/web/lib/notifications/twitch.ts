import 'server-only'
import type { NotificationConfig } from './config'
import { isRecord, isTwitchLogin } from './template'

export const twitchSubscriptionType = 'stream.online'
export const twitchSubscriptionVersion = '1'
export const twitchPendingVerification = 'webhook_callback_verification_pending'
const subscriptionPath = '/eventsub/subscriptions'

let cachedToken: { clientId: string; value: string; expires: number } | undefined

export function isTwitchId(value: unknown): value is string {
  return typeof value === 'string' && /^[\d]{1,30}$/.test(value)
}

export function isTwitchSubscriptionId(value: unknown): value is string {
  return typeof value === 'string' && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)
}

async function appAccessToken(config: NotificationConfig) {
  const now = Date.now()
  if (cachedToken?.clientId === config.twitchClientId && cachedToken.expires > now) return cachedToken.value

  const response = await fetch('https://id.twitch.tv/oauth2/token', {
    method: 'POST',
    body: new URLSearchParams({
      client_id: config.twitchClientId, client_secret: config.twitchClientSecret, grant_type: 'client_credentials',
    }),
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3_000),
  })
  if (!response.ok) throw new Error('Twitch app token request failed')
  const payload: unknown = await response.json()
  if (!isRecord(payload) || typeof payload.access_token !== 'string' || !/^[\da-z._~-]{1,1024}$/i.test(payload.access_token)
    || typeof payload.expires_in !== 'number' || !Number.isSafeInteger(payload.expires_in) || payload.expires_in < 1) {
    throw new Error('Invalid Twitch token response')
  }
  cachedToken = { clientId: config.twitchClientId, value: payload.access_token, expires: now + Math.max(payload.expires_in - 60, 0) * 1_000 }
  return cachedToken.value
}

async function helix(config: NotificationConfig, path: string, init?: RequestInit) {
  const request = async () => fetch('https://api.twitch.tv/helix' + path, {
    ...init,
    headers: { 'Client-Id': config.twitchClientId, Authorization: `Bearer ${await appAccessToken(config)}`, ...init?.headers },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3_000),
  })
  const first = await request()
  if (first.status !== 401) return first
  cachedToken = undefined
  await first.body?.cancel().catch(() => {})
  return request()
}

async function rows(response: Response) {
  if (!response.ok) throw new Error('Twitch API request failed')
  const payload: unknown = await response.json()
  if (!isRecord(payload) || !Array.isArray(payload.data)) throw new Error('Invalid Twitch API response')
  return (payload.data as unknown[]).filter(isRecord)
}

export async function findBroadcaster(config: NotificationConfig, login: string) {
  const [broadcaster] = await rows(await helix(config, '/users?' + new URLSearchParams({ login })))
  return broadcaster && isTwitchId(broadcaster.id) && isTwitchLogin(broadcaster.login) && broadcaster.login.toLowerCase() === login
    ? { id: broadcaster.id, login: broadcaster.login.toLowerCase() } : null
}

type TwitchSubscription = { id: string; status: string }

function relevantSubscription(value: Record<string, unknown>, config: NotificationConfig, broadcasterId: string): TwitchSubscription | null {
  if (value.type !== twitchSubscriptionType || value.version !== twitchSubscriptionVersion
    || !isTwitchSubscriptionId(value.id) || typeof value.status !== 'string' || !isRecord(value.condition)
    || value.condition.broadcaster_user_id !== broadcasterId || !isRecord(value.transport)
    || value.transport.method !== 'webhook' || value.transport.callback !== config.callback) return null
  return { id: value.id, status: value.status }
}

function usable(subscription: TwitchSubscription) {
  return subscription.status === 'enabled' || subscription.status === twitchPendingVerification
}

async function listSubscriptions(config: NotificationConfig, broadcasterId: string) {
  const search = new URLSearchParams({ user_id: broadcasterId, type: twitchSubscriptionType })
  return (await rows(await helix(config, subscriptionPath + '?' + search)))
    .map(row => relevantSubscription(row, config, broadcasterId)).filter(item => item !== null)
}

export async function ensureTwitchSubscription(config: NotificationConfig, broadcasterId: string) {
  const existing = (await listSubscriptions(config, broadcasterId)).find(usable)
  if (existing) return existing

  const response = await helix(config, subscriptionPath, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: twitchSubscriptionType,
      version: twitchSubscriptionVersion,
      condition: { broadcaster_user_id: broadcasterId },
      transport: { method: 'webhook', callback: config.callback, secret: config.eventSubSecret },
    }),
  })

  if (response.status === 409) {
    // A concurrent setup request can create this broadcaster's shared subscription first.
    await response.body?.cancel().catch(() => {})
    const concurrent = (await listSubscriptions(config, broadcasterId)).find(usable)
    if (concurrent) return concurrent
    throw new Error('Twitch subscription conflict')
  }

  const [row] = await rows(response)
  const result = row && relevantSubscription(row, config, broadcasterId)
  if (!result || !usable(result)) throw new Error('Invalid Twitch subscription response')
  return result
}

export async function readStreamDetails(config: NotificationConfig, broadcasterId: string, streamId: string) {
  const [stream] = await rows(await helix(config, '/streams?' + new URLSearchParams({ user_id: broadcasterId })))
  if (!stream || stream.id !== streamId) return null
  return {
    title: typeof stream.title === 'string' ? stream.title : '',
    game: typeof stream.game_name === 'string' ? stream.game_name : '',
  }
}
