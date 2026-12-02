import { NextResponse, type NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { dashboardRedirect, setCookie } from '@/lib/dashboard/session'
import { inviteOrigin, inviteStateCookie } from '@/lib/discord/invite'
import { oauthLocale } from '@/lib/discord/oauth'

export const runtime = 'nodejs'

export function POST(request: NextRequest) {
  const config = discordOAuthConfig()
  const origin = config?.origin ?? inviteOrigin(request.nextUrl.origin)
  if (!origin || request.nextUrl.origin !== origin || request.headers.get('origin') !== origin) {
    return new NextResponse(null, { status: 403, headers: { 'Cache-Control': 'no-store' } })
  }

  const response = dashboardRedirect(origin, null, oauthLocale(request.nextUrl.searchParams))
  const secure = origin.startsWith('https:')
  for (const kind of ['session', 'oauth', 'invite-result'] as const) setCookie(response, { secure }, kind, '', 0)
  response.cookies.set(inviteStateCookie(origin), '', { httpOnly: true, secure, sameSite: 'lax', path: '/', maxAge: 0 })
  return response
}
