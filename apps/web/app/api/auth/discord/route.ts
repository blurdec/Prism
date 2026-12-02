import { createHash, randomBytes } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { discordAuthorizationUrl, discordOAuthConfig, DISCORD_AUTH_PATH } from '@/lib/dashboard/config'
import { dashboardRedirect, nowSeconds, OAUTH_TTL, privateRedirect, seal, setCookie } from '@/lib/dashboard/session'
import { inviteOrigin } from '@/lib/discord/invite'
import { oauthLocale, oauthReturnPath } from '@/lib/discord/oauth'
import { localizePath } from '@/lib/i18n'
import { popupResult } from '@/lib/discord/popup-result'
import { siteUrl } from '@/lib/site-metadata'

export const runtime = 'nodejs'

export function GET(request: NextRequest) {
  const config = discordOAuthConfig()
  const locale = oauthLocale(request.nextUrl.searchParams)
  const popup = request.nextUrl.searchParams.get('popup') === '1'
  const returnTo = oauthReturnPath(request.nextUrl.searchParams.get('returnTo'))
  if (!config && popup) return popupResult('login', 'unavailable', returnTo)
  if (!config && returnTo) {
    const url = new URL(returnTo, inviteOrigin(request.nextUrl.origin) ?? siteUrl.origin)
    url.searchParams.set('auth', 'unavailable')
    return privateRedirect(url)
  }
  if (!config) return dashboardRedirect(inviteOrigin(request.nextUrl.origin) ?? siteUrl.origin, 'unavailable', locale)
  if (request.nextUrl.origin !== config.origin) {
    const url = new URL(localizePath(DISCORD_AUTH_PATH, locale), config.origin)
    if (popup) url.searchParams.set('popup', '1')
    if (returnTo) url.searchParams.set('returnTo', returnTo)
    return privateRedirect(url)
  }

  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const response = privateRedirect(discordAuthorizationUrl(config, state, challenge))
  setCookie(response, config, 'oauth', seal(config, 'oauth', { state, verifier, expiresAt: nowSeconds() + OAUTH_TTL, locale, ...(popup ? { popup: true } : {}), ...(returnTo ? { returnTo } : {}) }), OAUTH_TTL)
  return response
}
