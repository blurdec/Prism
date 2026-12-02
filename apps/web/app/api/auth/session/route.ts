import { NextResponse, type NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { cookieName, readSession } from '@/lib/dashboard/session'

export const dynamic = 'force-dynamic'
export function GET(request: NextRequest) {
  const config = discordOAuthConfig()
  const signedIn = !!config && !!readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  return NextResponse.json({ signedIn }, { headers: { 'Cache-Control': 'no-store' } })
}
