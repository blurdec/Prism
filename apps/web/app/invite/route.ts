import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { privateRedirect, setCookie } from '@/lib/dashboard/session'
import { buildBotInviteUrl, createInviteAttempt, inviteOrigin, inviteStateCookie } from '@/lib/discord/invite'
import { inviteCookieConfig } from '@/lib/discord/invite-result'
import { oauthLocale, OAUTH_TTL } from '@/lib/discord/oauth'
import { localizePath } from '@/lib/i18n'
import { popupResult } from '@/lib/discord/popup-result'
import { isSnowflake } from '@/types/discord'
import { readSource, sourceCookie } from '@/lib/growth/sources'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(request: NextRequest) {
  const locale = oauthLocale()
  const popup = request.nextUrl.searchParams.get('popup') === '1'
  const applicationId = process.env.DISCORD_APPLICATION_ID
  if (!isSnowflake(applicationId)) {
    if (popup) return popupResult('invite', 'unavailable')
    return new NextResponse(null, { status: 303, headers: {
      Location: localizePath('/invite/setup', locale), 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
    } })
  }

  const origin = inviteOrigin(request.nextUrl.origin)
  const requestedGuild = request.nextUrl.searchParams.get('guild_id')
  if (!origin || (requestedGuild !== null && !isSnowflake(requestedGuild)) || request.nextUrl.searchParams.getAll('guild_id').length > 1) {
    return new NextResponse('The Prism invite link is invalid.',
      { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }

  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const destination = buildBotInviteUrl(applicationId, { origin, state, challenge, guildId: requestedGuild ?? undefined })!
  const response = privateRedirect(destination)
  response.cookies.set(inviteStateCookie(origin), createInviteAttempt({ state, verifier, guildId: requestedGuild ?? undefined, locale, popup }), {
    httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/', maxAge: OAUTH_TTL,
  })
  // Where this invite came from (?ref=topgg, ?ref=tiktok, ...), counted once per server after the invite completes.
  const ref = readSource(request.nextUrl.searchParams.get('ref')) ?? readSource(request.cookies.get(sourceCookie)?.value) ?? 'direct'
  response.cookies.set(sourceCookie, ref, { httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/', maxAge: OAUTH_TTL })
  const config = inviteCookieConfig(origin)
  if (config) setCookie(response, config, 'invite-result', '', 0)
  return response
}
