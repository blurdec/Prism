import { timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { exchangeDiscordCode } from '@/lib/dashboard/discord'
import { cookieName, dashboardRedirect, nowSeconds, readAttempt, seal, SESSION_TTL, setCookie } from '@/lib/dashboard/session'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const config = dashboardConfig()
  if (!config) return dashboardRedirect(request.nextUrl.origin)
  if (request.nextUrl.origin !== config.origin) return dashboardRedirect(config.origin, true)

  const makeResponse = (failed: boolean) => {
    const response = dashboardRedirect(config.origin, failed)
    setCookie(response, config, 'oauth', '', 0)
    return response
  }

  const parameters = request.nextUrl.searchParams
  const state = parameters.get('state')
  const code = parameters.get('code')
  const issuer = parameters.get('iss')
  const attempt = readAttempt(config, request.cookies.get(cookieName(config, 'oauth'))?.value)
  if (!attempt || !state || !/^[\w-]{43}$/.test(state) || parameters.getAll('state').length !== 1
    || !code || code.length > 2048 || parameters.getAll('code').length !== 1 || parameters.has('error')
    || (issuer !== null && issuer !== 'https://discord.com')
    || !timingSafeEqual(Buffer.from(state), Buffer.from(attempt.state))) return makeResponse(true)

  try {
    const { accessToken, expiresIn } = await exchangeDiscordCode(config, code, attempt.verifier)
    const maxAge = Math.min(expiresIn, SESSION_TTL)
    const response = makeResponse(false)
    setCookie(response, config, 'session', seal(config, 'session', { accessToken, expiresAt: nowSeconds() + maxAge }), maxAge)
    return response
  } catch {
    return makeResponse(true)
  }
}
