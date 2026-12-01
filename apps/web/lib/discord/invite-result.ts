import 'server-only'
import { cookies, headers } from 'next/headers'
import type { SessionCookieConfig } from '../dashboard/session'
import { cookieName, readInviteResultCookie } from '../dashboard/session'
import { isSnowflake } from '../../types/discord'
import { inviteOrigin } from './invite'

export function inviteCookieConfig(origin: string): SessionCookieConfig | null {
  const clientId = process.env.DISCORD_APPLICATION_ID
  const sessionSecret = process.env.DASHBOARD_SESSION_SECRET
  if (!isSnowflake(clientId) || !sessionSecret || !/^[a-f\d]{64}$/i.test(sessionSecret)) return null
  return { origin, secure: origin.startsWith('https://'), clientId, sessionSecret }
}

export async function readInviteResult(guildId?: string) {
  if (!process.env.DASHBOARD_SESSION_SECRET || (guildId !== undefined && !isSnowflake(guildId))) return null

  const [requestHeaders, cookieStore] = await Promise.all([headers(), cookies()])
  const host = requestHeaders.get('host')
  if (!host) return null

  for (const protocol of ['https', 'http']) {
    const origin = inviteOrigin(`${protocol}://${host}`)
    const config = origin && inviteCookieConfig(origin)
    if (!config) continue
    const result = readInviteResultCookie(config, cookieStore.get(cookieName(config, 'invite-result'))?.value)
    if (result && (guildId === undefined || result.guildId === guildId)) return result
  }
  return null
}
