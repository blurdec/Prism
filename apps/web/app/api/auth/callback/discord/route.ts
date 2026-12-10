import { NextResponse, type NextRequest } from 'next/server'
import { exchangeDiscordCode, readDiscordIdentity } from '@/lib/dashboard/discord'
import { nowSeconds, OAUTH_TTL, privateRedirect, seal, SESSION_TTL, setCookie } from '@/lib/dashboard/session'
import { inviteOrigin, inviteStateCookie, INVITE_CALLBACK_PATH, parseInviteAttempt, readInviteCallback } from '@/lib/discord/invite'
import { inviteCookieConfig } from '@/lib/discord/invite-result'
import { dashboardConfig } from '@/lib/dashboard/config'
import { recordInstall } from '@/lib/growth/server'
import { readSource, sourceCookie } from '@/lib/growth/sources'
import { localizePath } from '@/lib/i18n'
import { popupResult } from '@/lib/discord/popup-result'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const origin = inviteOrigin(request.nextUrl.origin)
  if (!origin) return new NextResponse('The Discord callback URL is invalid.', { status: 400, headers: { 'Cache-Control': 'no-store' } })

  const stateCookie = inviteStateCookie(origin)
  const cookie = request.cookies.get(stateCookie)?.value
  const originalAttempt = parseInviteAttempt(cookie)
  const locale = 'en' as const
  const makeResponse = (result: 'failed' | 'unverified' | 'verified' = 'failed', guildId?: string) => {
    const destination = new URL(localizePath('/dashboard', locale), origin)
    if (result === 'verified') {
      destination.searchParams.set('invited', 'true')
    } else {
      destination.searchParams.set('invite', result)
    }
    if (guildId) destination.searchParams.set('guild_id', guildId)
    const response = originalAttempt?.popup ? popupResult('invite', result === 'verified' ? 'success' : result) : privateRedirect(destination)
    response.cookies.set(stateCookie, '', {
      httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/', maxAge: 0,
    })
    return response
  }

  const attempt = readInviteCallback(request.nextUrl.searchParams, cookie)
  const clientId = process.env.DISCORD_APPLICATION_ID
  if (!attempt || !isSnowflake(clientId)) return makeResponse()

  const clientSecret = process.env.DISCORD_CLIENT_SECRET
  if (!clientSecret) return makeResponse('unverified', attempt.guildId)

  try {
    const { accessToken, expiresIn, guildId } = await exchangeDiscordCode({ clientId, clientSecret, redirectUri: `${origin}${INVITE_CALLBACK_PATH}` }, attempt.code, attempt.verifier)
    if (guildId !== attempt.guildId) return makeResponse()
    const { guilds, viewer } = await readDiscordIdentity(accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return makeResponse()

    const config = inviteCookieConfig(origin)
    if (!config) return makeResponse('unverified', guildId)
    const source = readSource(request.cookies.get(sourceCookie)?.value)
    const dashboard = dashboardConfig()
    if (source && dashboard) await recordInstall(dashboard, guildId, source, viewer.id).catch(() => {})
    const response = makeResponse('verified', guildId)
    response.cookies.set(sourceCookie, '', { path: '/', maxAge: 0 })
    const sessionAge = Math.min(expiresIn, SESSION_TTL)
    setCookie(response, config, 'session', seal(config, 'session', { accessToken, expiresAt: nowSeconds() + sessionAge, viewer: { name: viewer.name, avatarUrl: viewer.avatarUrl } }), sessionAge)
    setCookie(response, config, 'invite-result', seal(config, 'invite-result', { guildId, expiresAt: nowSeconds() + OAUTH_TTL }), OAUTH_TTL)
    return response
  } catch {
    return makeResponse()
  }
}
