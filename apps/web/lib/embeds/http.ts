import 'server-only'
import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordOAuthConfig } from '../dashboard/config'
import { DiscordRequestError, discordFailure, readDiscordIdentity } from '../dashboard/discord'
import { cookieName, readSession } from '../dashboard/session'
import { createSettingsRateLimiter } from '../dashboard/settings-request'
import { canUseNotificationChannel, discordFetch, listEmbedChannels, type DiscordBotConfig } from '../notifications/discord'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '../notifications/request-body'
import { isRecord } from '../notifications/template'
import { isSnowflake } from '../../types/discord'
import { claimEmbedDelivery, finishEmbedDelivery, readEmbed, saveEmbed, type DeliveryResult } from './database'
import { embedMessagePayload, parseEmbedInput, parseEmbedSendInput, type EmbedSendInput } from './template'

type Operation = 'read' | 'channels' | 'save' | 'send'
const throttleRead = createSettingsRateLimiter(30, 60_000, 1_024)
const throttleSave = createSettingsRateLimiter(12, 60_000, 1_024)
const throttleSend = createSettingsRateLimiter(5, 60_000, 1_024)
const headers = { 'Cache-Control': 'no-store' }

const errors = {
  unavailable: 503,
  invalid_origin: 403,
  unauthorized: 401,
  forbidden: 403,
  invalid_request: 400,
  invalid_content_type: 415,
  request_too_large: 413,
  invalid_channel: 400,
  rate_limited: 429,
  request_conflict: 409,
  sending: 409,
  send_failed: 422,
  send_uncertain: 409,
  upstream_failed: 503,
} as const

function fail(code: keyof typeof errors, retryAfter?: number) {
  return Response.json({ code }, {
    status: errors[code],
    headers: { ...headers, ...(retryAfter !== undefined && { 'Retry-After': String(retryAfter) }) },
  })
}

function ok(body: unknown) {
  return Response.json(body, { headers })
}

async function sendEmbed(bot: DiscordBotConfig, input: EmbedSendInput, actorId: string): Promise<DeliveryResult> {
  const nonce = createHash('sha256').update(`embed:${input.guildId}:${actorId}:${input.requestId}`).digest('hex').slice(0, 24)
  try {
    const response = await discordFetch(bot, `/channels/${input.channelId}/messages`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(embedMessagePayload(input.template, nonce)),
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      if (response.status === 429) {
        const seconds = Number(response.headers.get('Retry-After') ?? '30')
        return { state: 'rate_limited', retryAfter: Number.isFinite(seconds) ? Math.max(1, Math.min(604_800, Math.ceil(seconds))) : 30 }
      }
      return { state: response.status >= 500 || response.status === 408 ? 'uncertain' : 'failed' }
    }
    const sent: unknown = await response.json()
    return isRecord(sent) && isSnowflake(sent.id) ? { state: 'sent', messageId: sent.id } : { state: 'uncertain' }
  } catch {
    return { state: 'uncertain' }
  }
}

export async function handleEmbedRequest(request: NextRequest, operation: Operation) {
  const auth = discordOAuthConfig()
  if (!auth) return fail('unavailable')
  const write = operation === 'save' || operation === 'send'
  if (request.nextUrl.origin !== auth.origin || (write && request.headers.get('origin') !== auth.origin)) return fail('invalid_origin')
  const session = readSession(auth, request.cookies.get(cookieName(auth, 'session'))?.value)
  if (!session) return fail('unauthorized')

  const throttle = operation === 'send' ? throttleSend : operation === 'save' ? throttleSave : throttleRead
  const retryAfter = throttle(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retryAfter !== null) return fail('rate_limited', retryAfter)

  const db = dashboardConfig(auth)
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if ((!db && operation !== 'channels') || (!discordBotToken && operation !== 'read')) return fail('unavailable')
  const bot = discordBotToken ? { discordBotId: auth.clientId, discordBotToken } : null

  let body: unknown
  if (write) {
    if (request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase() !== 'application/json') return fail('invalid_content_type')
    try {
      body = parseJsonBytes(await notificationRequestBytes(request, 48 * 1024))
    } catch (error) {
      return fail(error instanceof NotificationBodyError && error.status === 413 ? 'request_too_large' : 'invalid_request')
    }
  }

  const delivery = operation === 'send' ? parseEmbedSendInput(body) : null
  const input = operation === 'save' ? parseEmbedInput(body) : delivery
  const query = request.nextUrl.searchParams
  const guildId = write ? input?.guildId : query.get('guildId')
  if (!isSnowflake(guildId) || (!write && query.getAll('guildId').length !== 1)) return fail('invalid_request')

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return fail('forbidden')
    if (operation === 'channels') return bot ? ok({ channels: await listEmbedChannels(bot, guildId, viewer.id) }) : fail('unavailable')
    if (!db) return fail('unavailable')
    if (operation === 'read') return ok({ embed: await readEmbed(db.databaseUrl, guildId) })

    if (!bot || !input) return fail('unavailable')
    if (!await canUseNotificationChannel(bot, guildId, input.channelId, viewer.id, true, true)) return fail('invalid_channel')
    if (operation === 'save') return ok({ embed: await saveEmbed(db.databaseUrl, input) })
    if (!delivery) return fail('invalid_request')

    const payloadHash = createHash('sha256').update(JSON.stringify([delivery.channelId, delivery.template])).digest('hex')
    const claim = await claimEmbedDelivery(db.databaseUrl, delivery, viewer.id, payloadHash)
    if (claim.state === 'sent') return ok({ messageId: claim.messageId })
    if (claim.state === 'conflict') return fail('request_conflict')
    if (claim.state === 'sending') return fail('sending')
    if (claim.state === 'failed') return fail('send_failed')
    if (claim.state === 'uncertain') return fail('send_uncertain')
    if (claim.state === 'rate_limited') return fail('rate_limited', claim.retryAfter)

    const sent = await sendEmbed(bot, delivery, viewer.id)
    try {
      await finishEmbedDelivery(db.databaseUrl, delivery, viewer.id, sent)
    } catch {
      // The claim remains protected if Discord accepted the message and recording failed.
      return fail('send_uncertain')
    }
    if (sent.state === 'sent') return ok({ messageId: sent.messageId })
    if (sent.state === 'rate_limited') return fail('rate_limited', sent.retryAfter)
    return fail(sent.state === 'uncertain' ? 'send_uncertain' : 'send_failed')
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail('unauthorized')
    if (discordFailure(error)?.kind === 'rate-limited') return fail('rate_limited', (error as DiscordRequestError).retryAfter ?? undefined)
    return fail('upstream_failed')
  }
}
