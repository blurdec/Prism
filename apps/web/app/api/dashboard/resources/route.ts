import { createHash } from 'node:crypto'
import type { NextRequest } from 'next/server'
import { dashboardConfig, discordOAuthConfig } from '@/lib/dashboard/config'
import { caseTypeFor } from '@/lib/safety/cases'
import { readSafetySettings, recordAudit } from '@/lib/safety/database'
import { DiscordRequestError, discordFailureResponse, readDiscordIdentity } from '@/lib/dashboard/discord'
import { changeDiscordResource, ResourceError } from '@/lib/dashboard/discord-resources'
import { parseResourceChange } from '@/lib/dashboard/resource-changes'
import { resourceAuditEntry } from '@/lib/dashboard/resource-audit'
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
    const guild = guilds.find(item => item.id === parsed.body.guildId)
    if (!guild) return fail(403, 'You need Manage Server in the selected server.')
    const database = dashboardConfig(auth)
    let immunityRoleIds: string[] = []
    if (database && change.kind === 'moderation') {
      // Fail closed: a moderation action never runs when protected roles cannot be read.
      const safety = await readSafetySettings(database, guild.id).catch(() => undefined)
      if (safety === undefined) return fail(503, 'Could not check protected roles. Try again.')
      immunityRoleIds = safety?.immunityRoles.roleIds ?? []
    }
    const saved = await changeDiscordResource({ discordBotId: auth.clientId, discordBotToken }, guild.id, viewer.id, change, { immunityRoleIds })
    if (database && change.kind === 'moderation') {
      const type = caseTypeFor(change.action, change.minutes)
      const recorded = await recordAudit(database, guild.id, guild.name, { actorId: viewer.id, eventType: 'moderation.' + type,
        details: { targetId: change.userId, reason: change.reason, source: 'dashboard', ...(type === 'timeout' && { minutes: change.minutes }) } }, undefined, 120)
        .then(() => true, () => false)
      if (!recorded) return Response.json({ warning: 'Discord applied the action, but the case could not be recorded.' }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
    } else if (database && change.kind !== 'moderation') {
      // The change already happened in Discord; a missing Activity log row must not turn it into an error.
      await recordAudit(database, guild.id, guild.name, { actorId: viewer.id, ...resourceAuditEntry(change) })
        .catch(() => console.error('Prism could not record a role or channel change.'))
    }
    if (saved.name !== undefined) return Response.json({ name: saved.name }, { status: 200, headers: { 'Cache-Control': 'no-store' } })
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof ResourceError) return fail(error.status, error.message)
    if (error instanceof DiscordRequestError && error.status === 401) return fail(401, 'Sign in with Discord again.')
    const discord = discordFailureResponse(error)
    if (discord) return discord
    return fail(502, 'Discord could not confirm the change. Refresh before retrying.')
  }
}
