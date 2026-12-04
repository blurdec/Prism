import { createHash, timingSafeEqual } from 'node:crypto'
import { parseReactionRoleEvent } from '@/lib/community/reaction-roles'
import { applyReactionRole } from '@/lib/community/reaction-roles-server'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readSettingsRequest } from '@/lib/dashboard/settings-request'
import { isRecord } from '@/lib/notifications/template'

export const runtime = 'nodejs'
const digest = (value: string) => createHash('sha256').update(value).digest()

export async function POST(request: Request) {
  const config = dashboardConfig()
  const relayToken = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !relayToken || relayToken.length < 32 || !discordBotToken) return new Response(null, { status: 503 })
  if (!timingSafeEqual(digest('Bearer ' + relayToken), digest(request.headers.get('authorization') ?? ''))) return new Response(null, { status: 401 })
  const parsed = await readSettingsRequest(request, 2048)
  if ('error' in parsed) return new Response(null, { status: parsed.error === 'request_too_large' ? 413 : 400 })
  const { guildId, changes } = parsed.body
  const event = parseReactionRoleEvent(isRecord(changes) ? { ...changes, guildId } : null)
  if (!event) return new Response(null, { status: 400 })
  try {
    await applyReactionRole(config, { discordBotId: config.clientId, discordBotToken }, event)
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 502 })
  }
}
