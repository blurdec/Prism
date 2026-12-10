import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordOAuthConfig } from '@/lib/dashboard/config'
import { readSafetySettings, recordAudit } from '@/lib/safety/database'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'
import { AutoModError, parseAutoModChange, readAutoMod, saveAutoMod } from '@/lib/discord/automod'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
const reads = createSettingsRateLimiter(20, 60_000, 1024)
const writes = createSettingsRateLimiter(8, 60_000, 1024)

function json(body: unknown, status = 200, retryAfter?: number) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (retryAfter) headers.set('Retry-After', String(retryAfter))
  return Response.json(body, { status, headers })
}

function fail(status: number, error: string, retryAfter?: number) {
  return json({ error }, status, retryAfter)
}

async function handle(request: NextRequest, write: boolean) {
  const auth = discordOAuthConfig()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!auth || !discordBotToken) return fail(503, 'Prism’s Discord connection is unavailable.')
  if (request.nextUrl.origin !== auth.origin || (write && request.headers.get('origin') !== auth.origin)) {
    return fail(403, 'Request origin could not be verified.')
  }
  const session = readSession(auth, request.cookies.get(cookieName(auth, 'session'))?.value)
  if (!session) return fail(401, 'Sign in with Discord to continue.')

  const limiter = write ? writes : reads
  const retryAfter = limiter(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retryAfter !== null) return fail(429, 'Too many changes or refreshes. Try again shortly.', retryAfter)

  const guildParams = request.nextUrl.searchParams.getAll('guildId')
  let guildId: unknown = guildParams.length === 1 ? guildParams[0] : undefined
  let change = null
  if (write) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
    const parsed = await readSettingsRequest(request)
    if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid AutoMod request.')
    guildId = parsed.body.guildId
    change = parseAutoModChange(parsed.body.changes)
    if (!change) return fail(400, 'Choose a filter, a mention limit between 1 and 50, and a listed timeout.')
  }
  if (!isSnowflake(guildId)) return fail(400, 'Invalid Discord server.')

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    const guild = guilds.find(item => item.id === guildId)
    if (!guild) return fail(403, 'You need Manage Server in this Discord server.')
    const config = { discordBotId: auth.clientId, discordBotToken }
    if (change) {
      // New Prism rules start with the protected roles from the dashboard, when the database is reachable.
      const database = dashboardConfig(auth)
      const safety = database ? await readSafetySettings(database, guildId).catch(() => null) : null
      const rule = await saveAutoMod(config, guildId, viewer.id, change, safety?.immunityRoles.roleIds ?? [])
      if (database) await recordAudit(database, guildId, guild.name, { actorId: viewer.id, eventType: 'automod.updated',
        details: { filter: change.kind, enabled: change.enabled, ...(change.kind === 'mentions' && { mentionLimit: change.mentionLimit, detectRaids: change.detectRaids }), ...(change.kind === 'scam' && { alertChannelId: change.alertChannelId, timeoutMinutes: change.timeoutMinutes }) } })
        .catch(() => console.error('Prism could not record an AutoMod change.'))
      return json({ rule })
    }
    return json({ rules: await readAutoMod(config, guildId) })
  } catch (error) {
    if (error instanceof AutoModError) return fail(error.status, error.message)
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Sign in with Discord again.')
    const discord = discordFailureResponse(error)
    if (discord) return discord
    return fail(502, 'Discord could not confirm the request. Refresh the rules before trying again.')
  }
}

export const GET = (request: NextRequest) => handle(request, false)
export const PATCH = (request: NextRequest) => handle(request, true)
