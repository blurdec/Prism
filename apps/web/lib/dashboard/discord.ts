import 'server-only'
import type { DashboardGuild, DashboardIdentity } from '@/types/dashboard'
import { isSnowflake, type DiscordOAuthConfig } from './config'

const api = 'https://discord.com/api/v10'
const ADMINISTRATOR = 1n << 3n
const MANAGE_GUILD = 1n << 5n

export class DiscordRequestError extends Error {
  constructor(readonly status: number) {
    super('Discord request failed')
  }
}

async function discordJson<T>(path: string, options: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...options,
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new DiscordRequestError(response.status)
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
export async function readDiscordIdentity(accessToken: string): Promise<{ viewer: DashboardIdentity; guilds: DashboardGuild[]; memberGuilds: DashboardGuild[] }> {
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
