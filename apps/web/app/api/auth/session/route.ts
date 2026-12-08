import { NextResponse, type NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'

export const dynamic = 'force-dynamic'

/** Whether the visitor is signed in, and their Discord name and avatar for the nav: stored in the session at sign-in, or (older sessions) from the identity cache. */
export async function GET(request: NextRequest) {
  const config = discordOAuthConfig()
  const session = config ? readSession(config, request.cookies.get(cookieName(config, 'session'))?.value) : null
  let viewer: { name: string; avatarUrl: string | null } | null = null
  if (session?.viewer) viewer = session.viewer
  else if (session) {
    try {
      const { viewer: identity } = await readDiscordIdentity(session.accessToken)
      viewer = { name: identity.name, avatarUrl: identity.avatarUrl }
    } catch { /* Signed in, but Discord didn't answer: the nav shows a generic avatar. */ }
  }
  return NextResponse.json({ signedIn: !!session, viewer }, { headers: { 'Cache-Control': 'no-store, private' } })
}
