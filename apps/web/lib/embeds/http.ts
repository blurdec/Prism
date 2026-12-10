import 'server-only'
import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordOAuthConfig } from '../dashboard/config'
import { DiscordRequestError, discordFailure, readDiscordIdentity } from '../dashboard/discord'
import { cookieName, readSession } from '../dashboard/session'
import { createSettingsRateLimiter } from '../dashboard/settings-request'
import { canUseNotificationChannel, discordFetch, listEmbedChannels, type DiscordBotConfig } from '../notifications/discord'
import { NotificationBodyError, notificationRequestBytes, parseJsonBytes } from '../notifications/request-body'
import { isRecord, parseDiscordMessageTemplate } from '../notifications/template'
import { embedTemplateValues, renderEmbedTemplate } from './variables'
import { isSnowflake } from '../../types/discord'
import { claimEmbedDelivery, finishEmbedDelivery, readEmbed, saveEmbed, type DeliveryResult } from './database'
import { embedMessagePayload, parseEmbedInput, parseEmbedSendInput, webhookMessagePayload, type EmbedSendInput } from './template'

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
  expanded_message_invalid: 422,
  rate_limited: 429,
  request_conflict: 409,
  sending: 409,
  send_failed: 422,
  webhook_permission: 403,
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

const webhookName = 'Prism announcements'

/** Reuses the channel webhook Prism made before, or makes one. Needs Manage Webhooks in the channel. */
async function channelWebhook(bot: DiscordBotConfig, channelId: string): Promise<{ id: string; token: string } | 'forbidden' | null> {
  const list = await discordFetch(bot, `/channels/${channelId}/webhooks`)
  if (list.status === 403) { await list.body?.cancel().catch(() => {}); return 'forbidden' }
  if (!list.ok) { await list.body?.cancel().catch(() => {}); return null }
  const hooks: unknown = await list.json().catch(() => null)
  const mine = Array.isArray(hooks) ? hooks.find(hook => isRecord(hook) && hook.type === 1 && isRecord(hook.user)
    && hook.user.id === bot.discordBotId && hook.name === webhookName && typeof hook.token === 'string') : undefined
  if (mine) return { id: mine.id, token: mine.token }
  const created = await discordFetch(bot, `/channels/${channelId}/webhooks`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: webhookName }),
  })
  if (created.status === 403) { await created.body?.cancel().catch(() => {}); return 'forbidden' }
  const hook: unknown = created.ok ? await created.json().catch(() => null) : (await created.body?.cancel().catch(() => {}), null)
  return isRecord(hook) && isSnowflake(hook.id) && typeof hook.token === 'string' ? { id: hook.id, token: hook.token } : null
}

async function sendEmbed(bot: DiscordBotConfig, input: EmbedSendInput, actorId: string): Promise<DeliveryResult | 'webhook_permission'> {
  const nonce = createHash('sha256').update(`embed:${input.guildId}:${actorId}:${input.requestId}`).digest('hex').slice(0, 24)
  try {
    let response: Response
    if (input.sender) {
      const hook = await channelWebhook(bot, input.channelId)
      if (hook === 'forbidden') return 'webhook_permission'
      if (!hook) return { state: 'failed' }
      response = await discordFetch(bot, `/webhooks/${hook.id}/${hook.token}?wait=true`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(webhookMessagePayload(input.template, input.sender, input.image)),
      })
    } else {
      response = await discordFetch(bot, `/channels/${input.channelId}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(embedMessagePayload(input.template, nonce, input.image)),
      })
    }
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
    const guild = guilds.find(item => item.id === guildId)
    if (!guild) return fail('forbidden')
    if (operation === 'channels') return bot ? ok({ channels: await listEmbedChannels(bot, guildId, viewer.id) }) : fail('unavailable')
    if (!db) return fail('unavailable')
    if (operation === 'read') return ok({ embed: await readEmbed(db.databaseUrl, guildId) })

    if (!bot || !input) return fail('unavailable')
    if (!await canUseNotificationChannel(bot, guildId, input.channelId, viewer.id, true, true)) return fail('invalid_channel')
    if (operation === 'save') return ok({ embed: await saveEmbed(db.databaseUrl, input) })
    if (!delivery) return fail('invalid_request')

    const template = delivery.variablesEnabled
      ? parseDiscordMessageTemplate(renderEmbedTemplate(delivery.template, embedTemplateValues(guild.name, guildId, delivery.channelId)))
      : delivery.template
    const payload = [delivery.channelId, delivery.template, delivery.sender, delivery.image, ...(delivery.variablesEnabled ? [true] : [])]
    const payloadHash = createHash('sha256').update(JSON.stringify(payload)).digest('hex')
    const claim = await claimEmbedDelivery(db.databaseUrl, delivery, viewer.id, payloadHash, template !== null)
    if (claim.state === 'sent') return ok({ messageId: claim.messageId })
    if (claim.state === 'conflict') return fail('request_conflict')
    if (claim.state === 'sending') return fail('sending')
    if (claim.state === 'failed') return fail('send_failed')
    if (claim.state === 'uncertain') return fail('send_uncertain')
    if (claim.state === 'rate_limited') return fail('rate_limited', claim.retryAfter)

    if (claim.state === 'invalid' || !template) return fail('expanded_message_invalid')

    const attempt = await sendEmbed(bot, { ...delivery, template }, viewer.id)
    // Nothing was posted: record it as failed so the same request can be retried after fixing the permission.
    const sent: DeliveryResult = attempt === 'webhook_permission' ? { state: 'failed' } : attempt
    try {
      await finishEmbedDelivery(db.databaseUrl, delivery, viewer.id, sent)
    } catch {
      // The claim remains protected if Discord accepted the message and recording failed.
      return fail('send_uncertain')
    }
    if (attempt === 'webhook_permission') return fail('webhook_permission')
    if (sent.state === 'sent') return ok({ messageId: sent.messageId })
    if (sent.state === 'rate_limited') return fail('rate_limited', sent.retryAfter)
    return fail(sent.state === 'uncertain' ? 'send_uncertain' : 'send_failed')
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail('unauthorized')
    if (discordFailure(error)?.kind === 'rate-limited') return fail('rate_limited', (error as DiscordRequestError).retryAfter ?? undefined)
    return fail('upstream_failed')
  }
}
