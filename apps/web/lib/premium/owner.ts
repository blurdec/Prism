import 'server-only'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readDiscordIdentity } from '@/lib/dashboard/discord'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { ownerIds } from './orders'

/** The signed-in Discord user when they are a Prism owner (PRISM_OWNER_IDS), checked against Discord. */
export async function readOwner(request: { cookies: { get(name: string): { value: string } | undefined } }) {
  const config = dashboardConfig()
  const owners = ownerIds()
  if (!config || !owners.size) return null
  const session = readSession(config, request.cookies.get(cookieName(config, 'session'))?.value)
  if (!session) return null
  const { viewer } = await readDiscordIdentity(session.accessToken).catch(() => ({ viewer: null }))
  return viewer && owners.has(viewer.id) ? { config, ownerId: viewer.id } : null
}
