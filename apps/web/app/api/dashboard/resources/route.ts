import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { discordOAuthConfig } from '@/lib/dashboard/config'
import { DiscordRequestError, readDiscordIdentity } from '@/lib/dashboard/discord'
import { changeDiscordResource, ResourceError } from '@/lib/dashboard/discord-resources'
import { parseResourceChange } from '@/lib/dashboard/resource-changes'
import { cookieName, readSession } from '@/lib/dashboard/session'
import { createSettingsRateLimiter, readSettingsRequest } from '@/lib/dashboard/settings-request'

export const runtime = 'nodejs'
export const maxDuration = 30
const writes = createSettingsRateLimiter(8, 60_000, 1024)

function fail(status: number, error: string, retry?: number) {
  return Response.json({ error }, {
    status, headers: { 'Cache-Control': 'no-store', ...(retry && { 'Retry-After': String(retry) }) },
  })
}

export async function POST(request: NextRequest) {
  const auth = discordOAuthConfig()
  if (!auth) return fail(503, 'Discord sign-in is not configured.')
  if (request.nextUrl.origin !== auth.origin || request.headers.get('origin') !== auth.origin) return fail(403, 'Request origin could not be verified.')
  const session = readSession(auth, request.cookies.get(cookieName(auth, 'session'))?.value)
  if (!session) return fail(401, 'Sign in with Discord to continue.')
  const retry = writes(createHash('sha256').update(session.accessToken).digest('hex'))
  if (retry !== null) return fail(429, 'Too many changes. Wait a moment and try again.', retry)
  if (request.headers.get('content-type')?.split(';')[0]?.trim() !== 'application/json') return fail(415, 'Expected JSON.')
  const parsed = await readSettingsRequest(request)
  if ('error' in parsed) return fail(parsed.error === 'request_too_large' ? 413 : 400, 'Invalid request.')
  const change = parseResourceChange(parsed.body.changes)
  if (!change) return fail(400, 'Check the selected operation and input values.')
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!discordBotToken) return fail(503, 'Prism’s Discord connection is not configured.')

  try {
    const { viewer, guilds } = await readDiscordIdentity(session.accessToken)
    if (!guilds.some(guild => guild.id === parsed.body.guildId)) return fail(403, 'You need Manage Server in the selected server.')
    await changeDiscordResource({ discordBotId: auth.clientId, discordBotToken }, parsed.body.guildId, viewer.id, change)
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof ResourceError) return fail(error.status, error.message)
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Sign in with Discord again.')
    return fail(502, 'Discord could not confirm the change. Refresh before retrying.')
  }
}
