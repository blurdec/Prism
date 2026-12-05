import 'server-only'
import type { DashboardGuild, DashboardIdentity } from '@/types/dashboard'
import { isSnowflake, type DiscordOAuthConfig } from './config'
import { createIdentityCache, retryAfterSeconds } from './identity-cache'

const api = 'https://discord.com/api/v10'
const ADMINISTRATOR = 1n << 3n
const MANAGE_GUILD = 1n << 5n

/** status 0 means Discord didn't answer (timeout or network error). retryAfter is in seconds, set on 429 when known. */
export class DiscordRequestError extends Error {
  constructor(readonly status: number, readonly retryAfter: number | null = null) {
    super('Discord request failed')
  }
}

export type DiscordFailureKind = 'session' | 'rate-limited' | 'unavailable'

/** How a Discord failure should be explained to the viewer, or null when the error didn't come from Discord. */
export function discordFailure(error: unknown): { kind: DiscordFailureKind; retryAfter: number | null } | null {
  if (!(error instanceof DiscordRequestError)) return null
  if (error.status === 401) return { kind: 'session', retryAfter: null }
  if (error.status === 429) return { kind: 'rate-limited', retryAfter: error.retryAfter }
  if (error.status === 0 || error.status >= 500) return { kind: 'unavailable', retryAfter: null }
  return null
}

/** Standard JSON reply for a rate limit or a Discord outage; null for anything else so routes keep their own messages. */
export function discordFailureResponse(error: unknown) {
  const failure = discordFailure(error)
  if (failure?.kind === 'rate-limited') {
    const wait = failure.retryAfter
    return Response.json({
      error: wait ? `Discord is limiting requests. Try again in ${wait} seconds.` : 'Discord is limiting requests. Try again shortly.',
      code: 'discord_rate_limited', retryAfter: wait,
    }, { status: 429, headers: { 'Cache-Control': 'no-store', ...(wait ? { 'Retry-After': String(wait) } : {}) } })
  }
  if (failure?.kind === 'unavailable') return Response.json({
    error: 'Discord is temporarily unavailable. Try again in a moment.', code: 'discord_unavailable',
  }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
  return null
}

async function discordJson<T>(path: string, options: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(`${api}${path}`, {
      ...options,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.timeout(5_000),
    })
  } catch {
    throw new DiscordRequestError(0)
  }
  if (!response.ok) throw new DiscordRequestError(response.status, response.status === 429 ? retryAfterSeconds(response.headers) : null)
  return response.json() as Promise<T>
}

type DiscordGrantConfig = Pick<DiscordOAuthConfig, 'clientId' | 'clientSecret' | 'redirectUri'>

export async function exchangeDiscordCode(config: DiscordGrantConfig, code: string, verifier: string) {
  const result = await discordJson<{ access_token?: unknown; expires_in?: unknown; scope?: unknown; token_type?: unknown; guild?: unknown }>('/oauth2/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: config.redirectUri, code_verifier: verifier }),
  })

  const scopes = typeof result.scope === 'string' ? result.scope.split(/\s+/) : []
  if (typeof result.access_token !== 'string' || !/^[a-z\d._~-]{1,1024}$/i.test(result.access_token)
    || typeof result.expires_in !== 'number' || !Number.isSafeInteger(result.expires_in) || result.expires_in < 1
    || !scopes.includes('identify') || !scopes.includes('guilds')
    || typeof result.token_type !== 'string' || result.token_type.toLowerCase() !== 'bearer') throw new Error('Unexpected Discord OAuth response')

  const guildId = result.guild && typeof result.guild === 'object' && 'id' in result.guild && isSnowflake(result.guild.id)
    ? result.guild.id : null
  return { accessToken: result.access_token, expiresIn: result.expires_in, guildId }
}

export function canManageGuild(permissions: unknown) {
  if (typeof permissions !== 'string' || !/^\d{1,40}$/.test(permissions)) return false
  return (BigInt(permissions) & (MANAGE_GUILD | ADMINISTRATOR)) !== 0n
}

function discordImage(kind: 'icons' | 'avatars', id: string, hash: unknown) {
  return typeof hash === 'string' && /^(a_)?[a-f\d]{32}$/i.test(hash)
    ? `https://cdn.discordapp.com/${kind}/${id}/${hash}.webp?size=64` : null
}

// guilds: servers the viewer can manage (Manage Server or Administrator). memberGuilds: every server the viewer is in,
// used only to look up Prism Manager roles (Wave 3 staff management), which are then checked through the bot.
type DiscordIdentity = { viewer: DashboardIdentity; guilds: DashboardGuild[]; memberGuilds: DashboardGuild[] }

async function fetchDiscordIdentity(accessToken: string): Promise<DiscordIdentity> {
  const headers = { Authorization: `Bearer ${accessToken}` }
  const [user, guilds] = await Promise.all([
    discordJson<{ id: unknown; username: unknown; global_name?: unknown; avatar?: unknown }>('/users/@me', { headers }),
    discordJson<{ id: unknown; name: unknown; permissions: unknown; icon?: unknown }[]>('/users/@me/guilds?limit=200', { headers }),
  ])
  if (!isSnowflake(user.id) || typeof user.username !== 'string' || !Array.isArray(guilds)) throw new Error('Unexpected Discord user response')

  return {
    viewer: { id: user.id, name: typeof user.global_name === 'string' ? user.global_name : user.username, avatarUrl: discordImage('avatars', user.id, user.avatar) },
    guilds: guilds.flatMap(guild => isSnowflake(guild.id) && typeof guild.name === 'string' && canManageGuild(guild.permissions)
      ? [{ id: guild.id, name: guild.name, iconUrl: discordImage('icons', guild.id, guild.icon) }] : []),
    memberGuilds: guilds.flatMap(guild => isSnowflake(guild.id) && typeof guild.name === 'string'
      ? [{ id: guild.id, name: guild.name, iconUrl: discordImage('icons', guild.id, guild.icon) }] : []),
  }
}

// Fresh for 2 minutes; a copy up to 15 minutes old is used only while Discord rate-limits or is down. A 401 drops it.
const identityCache = createIdentityCache(fetchDiscordIdentity, {
  canServeStale: error => { const kind = discordFailure(error)?.kind; return kind === 'rate-limited' || kind === 'unavailable' },
  invalidates: error => discordFailure(error)?.kind === 'session',
})

export function readDiscordIdentity(accessToken: string): Promise<DiscordIdentity> {
  return identityCache.read(accessToken)
}

/** Sign-out and tests: drop the cached identity for this token. */
export function forgetDiscordIdentity(accessToken: string) {
  identityCache.forget(accessToken)
}
