import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { exchangeDiscordCode, readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, dashboardRedirect, nowSeconds, privateRedirect, readAttempt, seal, SESSION_TTL, setCookie } from '@/lib/dashboard/session'
import { inviteOrigin } from '@/lib/discord/invite'
import { popupResult } from '@/lib/discord/popup-result'
import { siteUrl } from '@/lib/site-metadata'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const config = discordOAuthConfig()
  if (!config) return dashboardRedirect(inviteOrigin(request.nextUrl.origin) ?? siteUrl.origin, 'unavailable')
  if (request.nextUrl.origin !== config.origin) return dashboardRedirect(config.origin, 'failed')

  const attempt = readAttempt(config, request.cookies.get(cookieName(config, 'oauth'))?.value)
  const makeResponse = (failed: boolean) => {
    const returnTo = attempt?.returnTo
    const destination = returnTo ? new URL(returnTo, config.origin) : null
    if (destination) destination.searchParams.set('auth', failed ? 'failed' : 'success')
    const response = attempt?.popup ? popupResult('login', failed ? 'failed' : 'success', returnTo)
      : destination ? privateRedirect(destination) : !attempt ? privateRedirect(new URL('/?auth=failed', config.origin)) : dashboardRedirect(config.origin, failed ? 'failed' : null, attempt.locale)
    setCookie(response, config, 'oauth', '', 0)
    return response
  }

  const parameters = request.nextUrl.searchParams
  const state = parameters.get('state')
  const code = parameters.get('code')
  const issuer = parameters.get('iss')
  if (!attempt || !state || !/^[\w-]{43}$/.test(state) || parameters.getAll('state').length !== 1
    || !code || code.length > 2048 || parameters.getAll('code').length !== 1 || parameters.has('error')
    || (issuer !== null && issuer !== 'https://discord.com') || parameters.getAll('iss').length > 1
    || !timingSafeEqual(Buffer.from(state), Buffer.from(attempt.state))) return makeResponse(true)

  try {
    const { accessToken, expiresIn } = await exchangeDiscordCode(config, code, attempt.verifier)
    const maxAge = Math.min(expiresIn, SESSION_TTL)
    // Also warms the identity cache the dashboard reads next; a Discord hiccup here only leaves the nav without a name.
    const viewer = await readDiscordIdentity(accessToken).then(({ viewer }) => ({ name: viewer.name, avatarUrl: viewer.avatarUrl }), () => undefined)
    const response = makeResponse(false)
    setCookie(response, config, 'session', seal(config, 'session', { accessToken, expiresAt: nowSeconds() + maxAge, ...(viewer ? { viewer } : {}) }), maxAge)
    return response
  } catch {
    return makeResponse(true)
  }
}
