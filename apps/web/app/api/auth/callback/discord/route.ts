import { NextResponse, type NextRequest } from 'next/server'
import { exchangeDiscordCode, readDiscordIdentity } from '@/lib/dashboard/discord'
import { nowSeconds, OAUTH_TTL, privateRedirect, seal, SESSION_TTL, setCookie } from '@/lib/dashboard/session'
import { inviteOrigin, inviteStateCookie, INVITE_CALLBACK_PATH, readInviteCallback } from '@/lib/discord/invite'
import { inviteCookieConfig } from '@/lib/discord/invite-result'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'

export async function GET(request: NextRequest) {
  const origin = inviteOrigin(request.nextUrl.origin)
  if (!origin) return new NextResponse('ลิงก์ตอบกลับจาก Discord ไม่ถูกต้อง', { status: 400, headers: { 'Cache-Control': 'no-store' } })

  const stateCookie = inviteStateCookie(origin)
  const makeResponse = (guildId?: string) => {
    const destination = new URL('/dashboard', origin)
    if (guildId) {
      destination.searchParams.set('invited', 'true')
      destination.searchParams.set('guild_id', guildId)
    } else {
      destination.searchParams.set('invite', 'failed')
    }
    const response = privateRedirect(destination)
    response.cookies.set(stateCookie, '', {
      httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/', maxAge: 0,
    })
    return response
  }

  const attempt = readInviteCallback(request.nextUrl.searchParams, request.cookies.get(stateCookie)?.value)
  const clientId = process.env.DISCORD_APPLICATION_ID
  if (!attempt || !isSnowflake(clientId)) return makeResponse()

  const clientSecret = process.env.DISCORD_CLIENT_SECRET
  if (!clientSecret) return makeResponse(attempt.guildId)

  try {
    const { accessToken, expiresIn, guildId } = await exchangeDiscordCode({ clientId, clientSecret, redirectUri: `${origin}${INVITE_CALLBACK_PATH}` }, attempt.code, attempt.verifier)
    if (guildId !== attempt.guildId) return makeResponse()
    const { guilds } = await readDiscordIdentity(accessToken)
    if (!guilds.some(guild => guild.id === guildId)) return makeResponse()

    const response = makeResponse(guildId)
    const config = inviteCookieConfig(origin)
    if (config) {
      const sessionAge = Math.min(expiresIn, SESSION_TTL)
      setCookie(response, config, 'session', seal(config, 'session', { accessToken, expiresAt: nowSeconds() + sessionAge }), sessionAge)
      setCookie(response, config, 'invite-result', seal(config, 'invite-result', { guildId, expiresAt: nowSeconds() + OAUTH_TTL }), OAUTH_TTL)
    }
    return response
  } catch {
    return makeResponse()
  }
}
