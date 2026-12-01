import { createHash, randomBytes } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordAuthorizationUrl, DISCORD_AUTH_PATH } from '@/lib/dashboard/config'
import { dashboardRedirect, nowSeconds, OAUTH_TTL, privateRedirect, seal, setCookie } from '@/lib/dashboard/session'

export const runtime = 'nodejs'

export function GET(request: NextRequest) {
  const config = dashboardConfig()
  if (!config) return dashboardRedirect(request.nextUrl.origin)
  if (request.nextUrl.origin !== config.origin) return privateRedirect(new URL(DISCORD_AUTH_PATH, config.origin))

  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const response = privateRedirect(discordAuthorizationUrl(config, state, challenge))
  setCookie(response, config, 'oauth', seal(config, 'oauth', { state, verifier, expiresAt: nowSeconds() + OAUTH_TTL }), OAUTH_TTL)
  return response
}
