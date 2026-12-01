import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { OAUTH_TTL, privateRedirect, setCookie } from '@/lib/dashboard/session'
import { buildBotInviteUrl, inviteOrigin, inviteStateCookie } from '@/lib/discord/invite'
import { inviteCookieConfig } from '@/lib/discord/invite-result'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export function GET(request: NextRequest) {
  const applicationId = process.env.DISCORD_APPLICATION_ID
  if (!isSnowflake(applicationId)) {
    return new NextResponse(null, { status: 303, headers: { Location: '/invite/setup', 'Cache-Control': 'no-store' } })
  }

  const origin = inviteOrigin(request.nextUrl.origin)
  const requestedGuild = request.nextUrl.searchParams.get('guild_id')
  if (!origin || (requestedGuild !== null && !isSnowflake(requestedGuild)) || request.nextUrl.searchParams.getAll('guild_id').length > 1) {
    return new NextResponse('ลิงก์เชิญ Prism ไม่ถูกต้อง', { status: 400, headers: { 'Cache-Control': 'no-store' } })
  }

  const state = randomBytes(32).toString('base64url')
  const verifier = randomBytes(32).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')
  const destination = buildBotInviteUrl(applicationId, { origin, state, challenge, guildId: requestedGuild ?? undefined })!
  const response = privateRedirect(destination)
  response.cookies.set(inviteStateCookie(origin), `${state}.${verifier}.${requestedGuild ?? ''}`, {
    httpOnly: true, secure: origin.startsWith('https://'), sameSite: 'lax', path: '/', maxAge: OAUTH_TTL,
  })
  const config = inviteCookieConfig(origin)
  if (config) setCookie(response, config, 'invite-result', '', 0)
  return response
}
