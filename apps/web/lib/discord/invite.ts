import { timingSafeEqual } from 'node:crypto'
import { isSnowflake } from '../../types/discord'
import { preferredSiteUrl, siteUrl } from '../site-metadata'
import type { Locale } from '../i18n'
import { nowSeconds, OAUTH_TTL } from './oauth'
import { bitfield, type Permission } from './permissions'

// What the everyday features need, so a fresh invite works without a second trip to Server Settings.
// Moderation powers (kick, ban, timeout, Manage Server) stay out: Readiness asks for them only when a server
// turns on a feature that uses them. The server owner can untick any of these on Discord's invite screen.
const baselinePermissions = [
  'VIEW_CHANNEL', 'SEND_MESSAGES', 'EMBED_LINKS', 'ATTACH_FILES', 'READ_MESSAGE_HISTORY', 'ADD_REACTIONS',
  'SEND_MESSAGES_IN_THREADS', 'CONNECT', 'SPEAK', 'USE_VAD', 'MANAGE_CHANNELS', 'MANAGE_ROLES',
  'MANAGE_MESSAGES', 'MOVE_MEMBERS', 'VIEW_AUDIT_LOG', 'MANAGE_WEBHOOKS', 'CREATE_EVENTS', 'SEND_POLLS',
  'SET_VOICE_CHANNEL_STATUS',
] as const satisfies readonly Permission[]

export const INVITE_CALLBACK_PATH = '/api/auth/callback/discord'
const oauthNonce = /^[A-Za-z0-9_-]{43}$/
const clockSkewSeconds = 15

export function inviteOrigin(requestOrigin: string, dashboardRedirectUri = process.env.DISCORD_REDIRECT_URI): string | null {
  try {
    const url = new URL(requestOrigin)
    if (url.origin !== requestOrigin) return null
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
    if (local && process.env.VERCEL_ENV !== 'production' && ['http:', 'https:'].includes(url.protocol)) return url.origin
    if (url.origin === preferredSiteUrl.origin || url.origin === siteUrl.origin) return url.origin
    if (url.protocol !== 'https:' || !dashboardRedirectUri) return null

    const redirect = new URL(dashboardRedirectUri)
    return redirect.origin === url.origin && redirect.pathname === '/api/auth/callback'
      && !redirect.search && !redirect.hash && !redirect.username && !redirect.password ? url.origin : null
  } catch {
    return null
  }
}

type InviteOptions = { origin: string; state: string; challenge: string; guildId?: string }

export function buildBotInviteUrl(applicationId: unknown, { origin, state, challenge, guildId }: InviteOptions): URL | null {
  if (!isSnowflake(applicationId)) return null
  const url = new URL('https://discord.com/oauth2/authorize')
  url.search = new URLSearchParams({
    client_id: applicationId,
    scope: 'bot applications.commands identify guilds',
    integration_type: '0',
    permissions: bitfield(baselinePermissions),
    response_type: 'code',
    redirect_uri: `${origin}${INVITE_CALLBACK_PATH}`,
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString()
  if (guildId) {
    url.searchParams.set('guild_id', guildId)
    url.searchParams.set('disable_guild_select', 'true')
  }
  return url
}

export function inviteStateCookie(origin: string) {
  return origin.startsWith('https://') ? '__Host-prism-invite-state' : 'prism-invite-state'
}

export function createInviteAttempt({ state, verifier, guildId, locale, popup = false, now = nowSeconds() }: {
  state: string; verifier: string; guildId?: string; locale: Locale; popup?: boolean; now?: number
}) {
  return [state, verifier, guildId ?? '', locale, now + OAUTH_TTL, ...(popup ? ['popup'] : [])].join('.')
}

export function parseInviteAttempt(cookie: string | undefined, now = nowSeconds()): {
  state: string; verifier: string; guildId: string; locale: Locale; popup?: boolean
} | null {
  if (!cookie || cookie.length > 136) return null
  const [state, verifier, guildId, locale, rawExpiry, ...extra] = cookie.split('.')
  const expiresAt = Number(rawExpiry)
  if (!state || !oauthNonce.test(state) || !verifier || !oauthNonce.test(verifier)
    || (guildId !== '' && !isSnowflake(guildId)) || (locale !== 'th' && locale !== 'en')
    || !rawExpiry || !/^\d{1,12}$/.test(rawExpiry) || expiresAt <= now || expiresAt > now + OAUTH_TTL + clockSkewSeconds
    || (extra.length > 0 && (extra.length !== 1 || extra[0] !== 'popup'))) return null
  return { state, verifier, guildId, locale, ...(extra[0] === 'popup' ? { popup: true } : {}) }
}

export function readInviteCallback(parameters: URLSearchParams, cookie: string | undefined, now = nowSeconds()) {
  const state = parameters.get('state')
  const code = parameters.get('code')
  const guildId = parameters.get('guild_id')
  const issuer = parameters.get('iss')
  const attempt = parseInviteAttempt(cookie, now)

  if (parameters.has('error') || (issuer !== null && issuer !== 'https://discord.com') || parameters.getAll('iss').length > 1
    || !state || !oauthNonce.test(state) || parameters.getAll('state').length !== 1
    || !code || code.length > 2048 || parameters.getAll('code').length !== 1
    || !isSnowflake(guildId) || parameters.getAll('guild_id').length !== 1
    || !attempt || (attempt.guildId && attempt.guildId !== guildId)
    || !timingSafeEqual(Buffer.from(state), Buffer.from(attempt.state))) return null

  return { code, guildId, verifier: attempt.verifier, locale: attempt.locale }
}
