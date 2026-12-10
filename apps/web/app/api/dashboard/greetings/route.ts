import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'
import { readGreetingDeliveries, readGreetings, saveGreeting } from '@/lib/greetings/database'
import { listEmbedPresets } from '@/lib/embeds/presets-server'
import { cardUrl } from '@/lib/greetings/card'
import { defaultGreeting, parseGreeting, type Greeting } from '@/lib/greetings/template'
import { canUseNotificationChannel, discordFetch, listMessageChannels } from '@/lib/notifications/discord'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(30, 60_000, 1024)
const writes = createSettingsRateLimiter(10, 60_000, 1024)

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

// Signed preview of the member card, rendered with the viewer's own name and avatar and a sample member number.
function previewCard(config: { origin: string; sessionSecret: string }, rule: Greeting, viewer: { name: string; avatarUrl?: string | null }, server: string) {
  if (rule.kind === 'welcome-dm' || rule.kind === 'boost') return null
  return cardUrl(config.origin, config.sessionSecret, { kind: rule.kind, username: viewer.name, server, count: 128, avatar: viewer.avatarUrl ?? '', color: rule.color })
}

async function handle(request: NextRequest, write: boolean) {
  const config = dashboardConfig()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !discordBotToken) return json({ error: 'Greetings are temporarily unavailable.' }, 503)
  if (request.nextUrl.origin !== config.origin || (write && request.headers.get('origin') !== config.origin))
    return json({ error: 'Invalid request origin.' }, 403)
  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return json({ error: 'Sign in with Discord to continue.' }, 401)
  const limit = write ? writes : reads
  if (limit(createHash('sha256').update(session.accessToken).digest('hex')) !== null)
    return json({ error: 'Too many requests. Try again in a minute.' }, 429)
  const ids = request.nextUrl.searchParams.getAll('guildId')
  let guildId = ids.length === 1 ? ids[0] : undefined
  let setting = null
  if (write) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json')
      return json({ error: 'Expected JSON.' }, 415)
    const result = await readSettingsRequest(request, 8192)
    if ('error' in result) return json({ error: 'Invalid settings.' }, result.error === 'request_too_large' ? 413 : 400)
    guildId = result.body.guildId
    setting = parseGreeting(result.body.changes)
    if (!setting) return json({ error: 'Check the message, destination and HTTPS banner URL.' }, 400)
  }
  if (!isSnowflake(guildId)) return json({ error: 'Invalid server.' }, 400)
  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    const guild = guilds.find(item => item.id === guildId)
    if (!guild) return json({ error: 'Manage Server is required.' }, 403)
    const bot = { discordBotId: config.clientId, discordBotToken }
    if (!setting) {
      // Delivery results and saved embeds are extras: the editor still loads if either query fails.
      const [rules, channels, deliveries, presets] = await Promise.all([
        readGreetings(config, guildId), listMessageChannels(bot, guildId, viewer.id),
        readGreetingDeliveries(config, guildId).catch(() => ({})),
        listEmbedPresets(config, guildId).catch(() => []),
      ])
      const cards = Object.fromEntries((['welcome', 'goodbye'] as const).map(kind => {
        const rule = rules.find(item => item.kind === kind)
        return [kind, previewCard(config, rule ?? defaultGreeting(kind), viewer, guild.name)]
      }))
      return json({ rules, channels, cards, deliveries, presets: presets.map(({ id, name, template }) => ({ id, name, template })), relayConfigured: (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32 })
    }
    if (setting.enabled && setting.kind !== 'welcome-dm'
      && !await canUseNotificationChannel(bot, guildId, setting.channelId, viewer.id, setting.format === 'embed', true))
      return json({ error: 'Choose a channel both you and Prism can post to.' }, 403)
    if (setting.enabled && setting.kind === 'welcome-dm') {
      const membership = await discordFetch(bot, '/guilds/' + guildId + '/members/' + config.clientId)
      if (membership.status === 403 || membership.status === 404) return json({ error: 'Add Prism to this server before turning on welcome DMs.' }, 403)
      if (!membership.ok) return json({ error: 'Could not verify that Prism joined this server.' }, 502)
    }
    await saveGreeting(config, guildId, setting)
    return json({ rule: setting, card: previewCard(config, setting, viewer, guild.name) })
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return json({ error: 'Sign in with Discord again.' }, 401)
    const discord = discordFailureResponse(error)
    if (discord) return discord
    return json({ error: 'Could not reach Discord or the settings database. Try again.' }, 502)
  }
}

export const GET = (request: NextRequest) => handle(request, false)
export const PATCH = (request: NextRequest) => handle(request, true)
