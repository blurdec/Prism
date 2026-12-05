import { createHash, timingSafeEqual } from 'node:crypto'
import { recordWorkerHealth } from '@/lib/dashboard/member-worker-health'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { finishDueGiveaways, type Runtime } from '@/lib/community/runtime'
import { syncDiscordCounters } from '@/lib/community/discord-counters-server'
import { syncShopStatuses } from '@/lib/community/shop-server'
import { pruneInviteTracking } from '@/lib/dashboard/invite-tracking-server'
import { runAutoDelete, runScheduled } from '@/lib/community/tools-runtime'
import { notificationBaseConfig } from '@/lib/notifications/config'
import { drainNotifications } from '@/lib/notifications/drain'

export const runtime = 'nodejs'
export const maxDuration = 30

const hash = (value: string) => createHash('sha256').update(value).digest()

// Called by the Member Worker about once a minute. Each job claims its own work.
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
    const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
    // Each job is independent: one failing does not stop the others.
    const alerts = notificationBaseConfig()
    const [ended, sent, deleted, shops, counters, liveAlerts] = await Promise.all([
      finishDueGiveaways(rt).catch(() => null), runScheduled(rt).catch(() => null), runAutoDelete(rt).catch(() => null),
      syncShopStatuses(rt).catch(() => null), syncDiscordCounters(rt).catch(() => null), pruneInviteTracking(config).catch(() => null),
      alerts ? drainNotifications(alerts).catch(() => null) : null,
    ])
    if (ended === null && sent === null && deleted === null && shops === null && counters === null) return new Response(null, { status: 502 })
    return Response.json({ ended, sent, deleted, shops, counters, liveAlerts })
  } catch {
    return new Response(null, { status: 502 })
  }
}
