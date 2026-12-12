import { createHash, timingSafeEqual } from 'node:crypto'
import { recordWorkerHealth } from '@/lib/dashboard/member-worker-health'
import { dashboardConfig, type DashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { finishDueGiveaways, type Runtime } from '@/lib/community/runtime'
import { syncDiscordCounters } from '@/lib/community/discord-counters-server'
import { syncShopStatuses } from '@/lib/community/shop-server'
import { pruneInviteTracking } from '@/lib/dashboard/invite-tracking-server'
import { runAutoDelete, runScheduled } from '@/lib/community/tools-runtime'
import { notificationBaseConfig } from '@/lib/notifications/config'
import { drainNotifications } from '@/lib/notifications/drain'
import { isGitHubSchedulerToken, looksLikeJwt } from '@/lib/community/scheduler-auth'
import { isDatabaseSchedulerToken } from '@/lib/community/database-scheduler'
import { runGoals } from '@/lib/community/goals-server'
import { runSpectrumRoles } from '@/lib/community/spectrum-server'
import { runBirthdays, runTimedRoles } from '@/lib/community/birthdays-server'

export const runtime = 'nodejs'
export const maxDuration = 30

const hash = (value: string) => createHash('sha256').update(value).digest()

const usable = (value: string | undefined) => value && value.length >= 32 ? value : null

async function fromScheduler(config: DashboardConfig, authorization: string, presented: Buffer) {
  const cronSecret = usable(process.env.CRON_SECRET?.trim())
  if (cronSecret && timingSafeEqual(hash('Bearer ' + cronSecret), presented)) return true
  const token = authorization.startsWith('Bearer ') ? authorization.slice(7) : ''
  if (looksLikeJwt(token)) return await isGitHubSchedulerToken(token).catch(() => false)
  return await isDatabaseSchedulerToken(config, token).catch(() => false)
}

// Called every minute by pg_cron in the settings database (its own secret), about once a minute by the Member Worker
// (relay token), and by the scheduled GitHub Action (GitHub's signed OIDC token, often hours late), or another
// scheduler with CRON_SECRET, so timed jobs keep running while the worker is offline. Each job claims its own work,
// so overlapping calls never repeat a job.
export async function POST(request: Request) {
  const config = dashboardConfig()
  const relayToken = usable(process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim())
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !discordBotToken) return new Response(null, { status: 503 })
  const authorization = request.headers.get('authorization') || ''
  const presented = hash(authorization)
  const fromWorker = !!relayToken && timingSafeEqual(hash('Bearer ' + relayToken), presented)
  if (!fromWorker && !await fromScheduler(config, authorization, presented)) return new Response(null, { status: 401 })
  // Only the worker reports its own gateway state.
  const gateway = fromWorker ? request.headers.get('x-prism-member-gateway') : null
  if (gateway !== null && gateway !== 'connected' && gateway !== 'disconnected') return new Response(null, { status: 400 })
  if (gateway !== null) {
    await recordWorkerHealth(config, gateway === 'connected').catch(() => console.warn('Could not store Member Worker health.'))
  }
  const bot = { discordBotId: config.clientId, discordBotToken }
  try {
    const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
    // Each job is independent: one failing does not stop the others.
    const alerts = notificationBaseConfig()
    const [ended, sent, deleted, shops, counters, , liveAlerts, goals, spectrum, birthdays, timedRoles] = await Promise.all([
      finishDueGiveaways(rt).catch(() => null), runScheduled(rt).catch(() => null), runAutoDelete(rt).catch(() => null),
      syncShopStatuses(rt).catch(() => null), syncDiscordCounters(rt).catch(() => null), pruneInviteTracking(config).catch(() => null),
      alerts ? drainNotifications(alerts).catch(() => null) : null,
      runGoals(rt).catch(() => null), runSpectrumRoles(rt).catch(() => null),
      runBirthdays(rt).catch(() => null), runTimedRoles(rt).catch(() => null),
    ])
    if (ended === null && sent === null && deleted === null && shops === null && counters === null) return new Response(null, { status: 502 })
    return Response.json({ ended, sent, deleted, shops, counters, liveAlerts, goals, spectrum, birthdays, timedRoles })
  } catch {
    return new Response(null, { status: 502 })
  }
}
