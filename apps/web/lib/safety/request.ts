import 'server-only'
import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, type DashboardConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { readSettingsRequest } from '@/lib/dashboard/settings-request'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { highestRole, memberGuildPermissions, roleList, type HierarchyRole } from '@/lib/dashboard/role-hierarchy'
import type { DashboardIdentity } from '@/types/dashboard'
import { isSnowflake } from '@/types/discord'

export function json(body: unknown, status = 200, retryAfter?: number) {
  const headers = new Headers({ 'Cache-Control': 'no-store' })
  if (retryAfter) headers.set('Retry-After', String(retryAfter))
  return Response.json(body, { status, headers })
}

export const fail = (status: number, error: string, retryAfter?: number) => json({ error }, status, retryAfter)

export type Authorized = {
  config: DashboardConfig; bot: DiscordBotConfig; viewer: DashboardIdentity; guildId: string; guildName: string; changes: unknown
}

// Same checks every dashboard write route uses: configured services, same-origin, a valid session,
// a per-session rate limit, a bounded JSON body, and Manage Server in the guild via Discord OAuth.
export async function authorize(request: NextRequest, write: boolean, limiter: (key: string) => number | null, maxBytes = 4096,
  validate?: (changes: unknown) => string | null): Promise<Authorized | Response> {
  const config = dashboardConfig()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !discordBotToken) return fail(503, 'Prism’s Discord or database connection is not configured.')
  if (request.nextUrl.origin !== config.origin || (write && request.headers.get('origin') !== config.origin))
    return fail(403, 'Request origin could not be verified.')
  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return fail(401, 'Sign in with Discord to continue.')
  const retry = limiter(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retry !== null) return fail(429, 'Too many requests. Try again shortly.', retry)
  const ids = request.nextUrl.searchParams.getAll('guildId')
  let guildId: unknown = ids.length === 1 ? ids[0] : undefined
  let changes: unknown = null
  if (write) {
    if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
    const parsed = await readSettingsRequest(request, maxBytes)
    if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid request.')
    guildId = parsed.body.guildId
    changes = parsed.body.changes
    // Reject malformed input before any Discord or database request.
    const problem = validate?.(changes)
    if (problem) return fail(400, problem)
  }
  if (!isSnowflake(guildId)) return fail(400, 'Invalid Discord server.')
  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    const guild = guilds.find(item => item.id === guildId)
    if (!guild) return fail(403, 'You need Manage Server in this Discord server.')
    return { config, bot: { discordBotId: config.clientId, discordBotToken }, viewer, guildId, guildName: guild.name, changes }
  } catch (error) {
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Sign in with Discord again.')
    return fail(502, 'Could not verify your Discord permissions. Try again.')
  }
}

export type GuildContext = {
  roles: HierarchyRole[]; ownerId: unknown; owner: boolean; incidents: Record<string, unknown>
  viewerRoles: unknown[]; botRoles: unknown[]; viewerBits: bigint; botBits: bigint
  viewerTop: HierarchyRole | undefined; botTop: HierarchyRole | undefined
}

async function read(bot: DiscordBotConfig, path: string): Promise<unknown> {
  const response = await discordFetch(bot, path)
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
  return response.json()
}

export async function readGuildContext(bot: DiscordBotConfig, guildId: string, viewerId: string): Promise<GuildContext | null> {
  const [guild, roleRows, viewer, member] = await Promise.all([
    read(bot, '/guilds/' + guildId), read(bot, '/guilds/' + guildId + '/roles'),
    read(bot, '/guilds/' + guildId + '/members/' + viewerId), read(bot, '/guilds/' + guildId + '/members/' + bot.discordBotId),
  ])
  if (!isRecord(guild) || !Array.isArray(roleRows) || !isRecord(viewer) || !Array.isArray(viewer.roles)
    || !isRecord(member) || !Array.isArray(member.roles)) return null
  const roles = roleList(roleRows)
  return {
    roles, ownerId: guild.owner_id, owner: guild.owner_id === viewerId,
    incidents: isRecord(guild.incidents_data) ? guild.incidents_data : {},
    viewerRoles: viewer.roles, botRoles: member.roles,
    viewerBits: memberGuildPermissions(roles, viewerId, guild.owner_id, guildId, viewer.roles),
    botBits: memberGuildPermissions(roles, bot.discordBotId, guild.owner_id, guildId, member.roles),
    viewerTop: highestRole(roles, viewer.roles), botTop: highestRole(roles, member.roles),
  }
}

export function has(bits: bigint, required: bigint) {
  return (bits & required) === required
}
