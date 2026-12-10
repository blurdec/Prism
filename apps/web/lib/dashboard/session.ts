import 'server-only'
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { localizePath, type Locale } from '../i18n'
import { nowSeconds, oauthReturnPath } from '../discord/oauth'
import { DASHBOARD_PATH, isSnowflake, type DiscordOAuthConfig } from './config'

export { nowSeconds, OAUTH_TTL } from '../discord/oauth'
// As long as Discord's access token (7 days), so phones stay signed in; signing out clears it at once.
export const SESSION_TTL = 7 * 24 * 60 * 60

// viewer: the Discord name and avatar read at sign-in, so the site nav can show them without asking Discord again.
export type SessionViewer = { name: string; avatarUrl: string | null }
type Session = { accessToken: string; expiresAt: number; viewer?: SessionViewer }

function sessionViewer(value: unknown): SessionViewer | undefined {
  if (!value || typeof value !== 'object' || !('name' in value) || typeof value.name !== 'string' || !value.name || value.name.length > 100) return undefined
  const avatar = 'avatarUrl' in value ? value.avatarUrl : null
  return { name: value.name, avatarUrl: typeof avatar === 'string' && avatar.startsWith('https://cdn.discordapp.com/avatars/') ? avatar : null }
}
type OAuthAttempt = { state: string; verifier: string; expiresAt: number; locale: Locale; popup?: boolean; returnTo?: string }
type InviteResult = { guildId: string; expiresAt: number }
type CookieKind = 'oauth' | 'session' | 'invite-result'
export type SessionCookieConfig = Pick<DiscordOAuthConfig, 'clientId' | 'origin' | 'secure' | 'sessionSecret'>

export function cookieName(config: Pick<SessionCookieConfig, 'secure'>, kind: CookieKind) {
  return `${config.secure ? '__Host-' : ''}prism-${kind}`
}

function cookieContext(config: SessionCookieConfig, kind: CookieKind) {
  return Buffer.from(`${cookieName(config, kind)}:${config.clientId}:${config.origin}`)
}

export function seal(config: SessionCookieConfig, kind: CookieKind, value: Session | OAuthAttempt | InviteResult) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', Buffer.from(config.sessionSecret, 'hex'), iv)
  cipher.setAAD(cookieContext(config, kind))
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64url')
}

function open(config: SessionCookieConfig, kind: CookieKind, cookie: string | undefined): unknown {
  if (!cookie || cookie.length > 3800 || !/^[\w-]+$/.test(cookie)) return null

  try {
    const data = Buffer.from(cookie, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(config.sessionSecret, 'hex'), data.subarray(0, 12))
    decipher.setAAD(cookieContext(config, kind))
    decipher.setAuthTag(data.subarray(12, 28))
    return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8'))
  } catch {
    return null
  }
}

function unexpired(value: unknown): value is { expiresAt: number } {
  return Boolean(value && typeof value === 'object' && 'expiresAt' in value
    && typeof value.expiresAt === 'number' && Number.isSafeInteger(value.expiresAt) && value.expiresAt > nowSeconds())
}

export function readAttempt(config: SessionCookieConfig, cookie?: string): OAuthAttempt | null {
  const attempt = open(config, 'oauth', cookie)
  if (!unexpired(attempt) || !('state' in attempt) || typeof attempt.state !== 'string' || !/^[\w-]{43}$/.test(attempt.state)
    || !('verifier' in attempt) || typeof attempt.verifier !== 'string' || !/^[\w-]{43}$/.test(attempt.verifier)) return null
  const locale = 'locale' in attempt && attempt.locale === 'en' ? 'en' : 'th'
  const returnTo = 'returnTo' in attempt ? oauthReturnPath(attempt.returnTo) : undefined
  return { state: attempt.state, verifier: attempt.verifier, expiresAt: attempt.expiresAt, locale, ...('popup' in attempt && attempt.popup === true ? { popup: true } : {}), ...(returnTo ? { returnTo } : {}) }
}

export function readSession(config: SessionCookieConfig, cookie?: string): Session | null {
  const session = open(config, 'session', cookie)
  if (!unexpired(session) || !('accessToken' in session) || typeof session.accessToken !== 'string'
    || !/^[a-z\d._~-]{1,1024}$/i.test(session.accessToken)) return null
  const viewer = 'viewer' in session ? sessionViewer(session.viewer) : undefined
  return { accessToken: session.accessToken, expiresAt: session.expiresAt, ...(viewer ? { viewer } : {}) }
}

export function readInviteResultCookie(config: SessionCookieConfig, cookie: string | undefined) {
  const result = open(config, 'invite-result', cookie)
  if (!unexpired(result) || !('guildId' in result) || !isSnowflake(result.guildId)) return null
  return { guildId: result.guildId }
}

export function setCookie(res: NextResponse, config: Pick<SessionCookieConfig, 'secure'>, kind: CookieKind, value: string, maxAge: number) {
  res.cookies.set(cookieName(config, kind), value, { httpOnly: true, secure: config.secure, sameSite: 'lax', path: '/', maxAge })
}

export function privateRedirect(url: URL) {
  return NextResponse.redirect(url, { status: 303, headers: { 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' } })
}

export function dashboardRedirect(origin: string, auth: 'failed' | 'unavailable' | null = null, locale: Locale = 'en') {
  const url = new URL(localizePath(DASHBOARD_PATH, locale), origin)
  if (auth) url.searchParams.set('auth', auth)
  return privateRedirect(url)
}
