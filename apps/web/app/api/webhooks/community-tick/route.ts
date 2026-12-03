import { createHash, timingSafeEqual } from 'node:crypto'
import { dashboardConfig } from '@/lib/dashboard/config'
import { discordFetch } from '@/lib/notifications/discord'
import { finishDueGiveaways, type Runtime } from '@/lib/community/runtime'
import { runAutoDelete, runScheduled } from '@/lib/community/tools-runtime'

export const runtime = 'nodejs'
export const maxDuration = 30

const hash = (value: string) => createHash('sha256').update(value).digest()

// Called by the Member Worker about once a minute: ends giveaways whose time is up, sends scheduled messages
// and reminders, and runs auto delete. Each job is atomic or leased, so overlapping calls never repeat work.
export async function POST(request: Request) {
  const config = dashboardConfig()
  const token = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !token || token.length < 32 || !discordBotToken) return new Response(null, { status: 503 })
  if (!timingSafeEqual(hash('Bearer ' + token), hash(request.headers.get('authorization') || ''))) return new Response(null, { status: 401 })
  const bot = { discordBotId: config.clientId, discordBotToken }
  try {
    const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
    // Each job is independent: one failing does not stop the others.
    const [ended, sent, deleted] = await Promise.all([
      finishDueGiveaways(rt).catch(() => null), runScheduled(rt).catch(() => null), runAutoDelete(rt).catch(() => null),
    ])
    if (ended === null && sent === null && deleted === null) return new Response(null, { status: 502 })
    return Response.json({ ended, sent, deleted })
  } catch {
    return new Response(null, { status: 502 })
  }
}
