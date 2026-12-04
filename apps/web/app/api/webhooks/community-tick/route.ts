import { createHash, timingSafeEqual } from 'node:crypto'
import { recordWorkerHealth } from '@/lib/dashboard/member-worker-health'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { finishDueGiveaways, type Runtime } from '@/lib/community/runtime'
import { deliverAnnouncements } from '@/lib/community/announcements-server'
import { syncShopStatuses } from '@/lib/community/shop-server'
import { pruneInviteTracking } from '@/lib/dashboard/invite-tracking-server'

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
  const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
  const jobs = await Promise.allSettled([
    finishDueGiveaways(rt),
    deliverAnnouncements(config, bot),
    syncShopStatuses(rt),
    pruneInviteTracking(config),
  ])
  const names = ['giveaway', 'announcement', 'shop status', 'invite history']
  jobs.forEach((job, index) => {
    if (job.status === 'rejected') console.warn('Prism failed the scheduled ' + names[index] + ' check.')
  })
  if (jobs.some(job => job.status === 'rejected')) return new Response(null, { status: 502 })
  const [giveaways, announcements, shops] = jobs
  return Response.json({
    ended: giveaways?.status === 'fulfilled' ? giveaways.value : 0,
    announcements: announcements?.status === 'fulfilled' ? announcements.value : 0,
    shops: shops?.status === 'fulfilled' ? shops.value : 0,
  })
}
