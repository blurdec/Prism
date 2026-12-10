import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordOAuthConfig } from '@/lib/dashboard/config'
import { saveCommunityModule } from '@/lib/community/database'
import { parseCommunityChange, type VerificationSettings } from '@/lib/community/settings'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'
import { eligibleButtonRoles, roleMenuComponents, roleMenuLimit, rolePanelComponents, type RolePanelKind } from '@/lib/discord/button-roles'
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
  let input: { channelId: string; roleIds: string[]; message: string; nonce: string; kind?: RolePanelKind | 'menu'; multi?: boolean; texts?: VerificationSettings } | null = null
  if (publish) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
    const parsed = await readSettingsRequest(request)
    if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid panel request.')
    const { changes } = parsed.body
    guildId = parsed.body.guildId
    const menu = isRecord(changes) && changes.kind === 'menu'
    const roleIds = menu && isRecord(changes) ? changes.roleIds : isRecord(changes) ? [changes.roleId] : null
    if (!isRecord(changes) || !isSnowflake(changes.channelId) || !Array.isArray(roleIds) || !roleIds.length || roleIds.length > roleMenuLimit
      || !roleIds.every(isSnowflake) || new Set(roleIds).size !== roleIds.length
      || (menu && typeof changes.multi !== 'boolean')
      || typeof changes.message !== 'string' || !changes.message.trim() || changes.message.length > 500
      || (changes.kind !== undefined && changes.kind !== 'roles' && changes.kind !== 'verification' && changes.kind !== 'menu')
      || typeof changes.nonce !== 'string' || !/^[0-9a-f]{24}$/.test(changes.nonce)) return fail(400, 'Choose a channel and role and enter a message of up to 500 characters.')
    // Verification panels may carry the "why verify" answer and the success reply; they are saved for the buttons to read.
    const texts = changes.kind === 'verification' && (changes.why !== undefined || changes.success !== undefined)
      ? parseCommunityChange({ module: 'verification', settings: { why: changes.why ?? '', success: changes.success ?? '' } }, 'verification') : undefined
    if (texts === null) return fail(400, 'Keep the “why verify” text under 1,000 characters and the success message under 500.')
    input = { channelId: changes.channelId, roleIds, message: changes.message.trim(), nonce: changes.nonce,
      ...(changes.kind === 'verification' || menu ? { kind: changes.kind as RolePanelKind | 'menu' } : {}), ...(menu ? { multi: changes.multi as boolean } : {}),
      ...(texts?.module === 'verification' ? { texts: texts.settings } : {}) }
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
      if (!roles) return fail(403, 'Prism can’t read this server’s roles. Make sure Prism is still in the server, then refresh.')
      return json({ roles, channels })
    }
    const roleIds = input.roleIds
    const [roles, allowedChannel] = await Promise.all([
      eligibleButtonRoles(config, guildId, viewer.id),
      canUseNotificationChannel(config, guildId, input.channelId, viewer.id, true, true),
    ])
    const chosen = roleIds.map(id => roles?.find(role => role.id === id))
    if (!chosen.every(role => role !== undefined) || !allowedChannel) return fail(403, 'Prism or your account cannot use this role or channel.')
    if (input.texts) {
      const db = dashboardConfig(auth)
      if (!db) return fail(503, 'The settings database is not configured, so the verification texts can’t be saved.')
      await saveCommunityModule(db, guildId, guilds.find(guild => guild.id === guildId)?.name ?? guildId, viewer.id, { module: 'verification', settings: input.texts })
    }

    const response = await discordFetch(config, `/channels/${input.channelId}/messages`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        content: input.message, allowed_mentions: { parse: [] },
        nonce: createHash('sha256').update(`${guildId}:${viewer.id}:${JSON.stringify(input)}`).digest('hex').slice(0, 24), enforce_nonce: true,
        components: input.kind === 'menu'
          ? roleMenuComponents(guildId, chosen as { id: string; name: string }[], input.multi ?? true, auth.sessionSecret)
          : rolePanelComponents(guildId, roleIds[0]!, input.kind ?? 'roles', auth.sessionSecret, { why: !!input.texts?.why }),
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
