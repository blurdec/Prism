import { createHash, timingSafeEqual } from 'node:crypto'
import { recordWorkerHealth } from '@/lib/dashboard/member-worker-health'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { finishDueGiveaways } from '@/lib/community/runtime'

export const runtime = 'nodejs'
export const maxDuration = 30

const hash = (value: string) => createHash('sha256').update(value).digest()

// Called by the Member Worker about once a minute to end giveaways whose time is up.
// Ending is atomic, so overlapping calls never draw winners twice.
export async function POST(request: Request) {
  const config = dashboardConfig()
  const token = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !token || token.length < 32 || !discordBotToken) return new Response(null, { status: 503 })
  if (!timingSafeEqual(hash('Bearer ' + token), hash(request.headers.get('authorization') || ''))) return new Response(null, { status: 401 })
  const gateway = request.headers.get('x-prism-member-gateway')
  if (gateway !== null && gateway !== 'connected' && gateway !== 'disconnected') return new Response(null, { status: 400 })
  if (gateway !== null) {
    await recordWorkerHealth(config, gateway === 'connected').catch(() => console.warn('Could not store Member Worker health.'))
  }
  const bot = { discordBotId: config.clientId, discordBotToken }
  try {
    const ended = await finishDueGiveaways({ config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) })
    return Response.json({ ended })
  } catch {
    return new Response(null, { status: 502 })
  }
}
