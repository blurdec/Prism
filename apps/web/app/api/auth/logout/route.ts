import { NextResponse, type NextRequest } from 'next/server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { dashboardRedirect, setCookie } from '@/lib/dashboard/session'

export const runtime = 'nodejs'

export function POST(request: NextRequest) {
  const config = dashboardConfig()
  const origin = config?.origin ?? request.nextUrl.origin
  if (request.headers.get('origin') !== origin) return new NextResponse(null, { status: 403, headers: { 'Cache-Control': 'no-store' } })

  const response = dashboardRedirect(origin)
  if (config) {
    setCookie(response, config, 'session', '', 0)
    setCookie(response, config, 'oauth', '', 0)
  }
  return response
}
