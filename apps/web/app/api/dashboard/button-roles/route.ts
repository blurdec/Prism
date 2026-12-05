import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'
import { eligibleButtonRoles, rolePanelComponents, type RolePanelKind } from '@/lib/discord/button-roles'
import { canUseNotificationChannel, discordFetch, listEmbedChannels } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
const readLimit = createSettingsRateLimiter(20, 60_000, 1024)
const publishLimit = createSettingsRateLimiter(5, 60_000, 1024)

function json(body: unknown, status = 200) {
  return Response.json(body, { status, headers: { 'Cache-Control': 'no-store' } })
}

function fail(status: number, error: string) {
  return json({ error }, status)
}

async function handle(request: NextRequest, publish: boolean) {
  const auth = discordOAuthConfig()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!auth || !discordBotToken) return fail(503, 'Prism’s Discord connection is not configured.')
  if (request.nextUrl.origin !== auth.origin || (publish && request.headers.get('origin') !== auth.origin)) return fail(403, 'Request origin could not be verified.')
  const session = readSession(auth, request.cookies.get(cookieName(auth, 'session'))?.value)
  if (!session) return fail(401, 'Sign in with Discord to continue.')
  const throttle = publish ? publishLimit : readLimit
  if (throttle(createHash('sha256').update(session.accessToken).digest('hex')) !== null) return fail(429, 'Too many requests. Try again in a minute.')

  const guildIds = request.nextUrl.searchParams.getAll('guildId')
  let guildId = guildIds[0]
  let input: { channelId: string; roleId: string; message: string; nonce: string; kind?: RolePanelKind } | null = null
  if (publish) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
    const parsed = await readSettingsRequest(request)
    if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid panel request.')
    const { changes } = parsed.body
    guildId = parsed.body.guildId
    if (!isRecord(changes) || !isSnowflake(changes.channelId) || !isSnowflake(changes.roleId)
      || typeof changes.message !== 'string' || !changes.message.trim() || changes.message.length > 500
      || (changes.kind !== undefined && changes.kind !== 'roles' && changes.kind !== 'verification')
      || typeof changes.nonce !== 'string' || !/^[0-9a-f]{24}$/.test(changes.nonce)) return fail(400, 'Choose a channel and role and enter a message of up to 500 characters.')
    input = { channelId: changes.channelId, roleId: changes.roleId, message: changes.message.trim(), nonce: changes.nonce, ...(changes.kind === 'verification' ? { kind: changes.kind } : {}) }
  }
  if (!isSnowflake(guildId) || (!publish && guildIds.length !== 1)) return fail(400, 'Invalid Discord server.')

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return fail(403, 'You cannot manage this server.')
    const config = { discordBotId: auth.clientId, discordBotToken }
    if (!input) {
      const [roles, channels] = await Promise.all([
        eligibleButtonRoles(config, guildId, viewer.id), listEmbedChannels(config, guildId, viewer.id),
      ])
      if (!roles) return fail(503, 'Could not load Discord roles. Check that Prism is installed.')
      return json({ roles, channels })
    }
    const roleId = input.roleId
    const [roles, allowedChannel] = await Promise.all([
      eligibleButtonRoles(config, guildId, viewer.id),
      canUseNotificationChannel(config, guildId, input.channelId, viewer.id, true, true),
    ])
    if (!roles?.some(role => role.id === roleId) || !allowedChannel) return fail(403, 'Prism or your account cannot use this role or channel.')

    const response = await discordFetch(config, `/channels/${input.channelId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: input.message, allowed_mentions: { parse: [] },
        nonce: createHash('sha256').update(`${guildId}:${viewer.id}:${JSON.stringify(input)}`).digest('hex').slice(0, 24), enforce_nonce: true,
        components: rolePanelComponents(guildId, roleId, input.kind ?? 'roles', auth.sessionSecret),
      }),
    })
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return response.status >= 500 ? fail(502, 'Discord did not confirm delivery. Check the target channel before retrying.')
        : fail(422, 'Discord did not accept the panel. Check the channel permissions.')
    }
    const message: unknown = await response.json()
    if (!isRecord(message) || !isSnowflake(message.id)) return fail(502, 'Could not confirm delivery. Check the target channel.')
    return json({ url: `https://discord.com/channels/${guildId}/${input.channelId}/${message.id}` }, 201)
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Reconnect your Discord account.')
    const discord = discordFailureResponse(error)
    if (discord) return discord
    return fail(503, input ? 'Could not confirm delivery. Check the target channel before retrying.' : 'Could not load data from Discord.')
  }
}

export async function GET(request: NextRequest) {
  return handle(request, false)
}

export async function POST(request: NextRequest) {
  return handle(request, true)
}
