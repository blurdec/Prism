import { createHash, timingSafeEqual } from 'node:crypto'
import { awardVoiceXp, readCommunitySettings } from '@/lib/community/database'
import { bumpActivity } from '@/lib/community/activity-server'
import { canEarnLightAt } from '@/lib/community/levels'
import { applyLightLevel, type Runtime } from '@/lib/community/runtime'
import { parseVoiceAttendance } from '@/lib/community/voice'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readSettingsRequest } from '@/lib/dashboard/settings-request'
import { discordFetch } from '@/lib/notifications/discord'

export const runtime = 'nodejs'
export const maxDuration = 30
const hash = (value: string) => createHash('sha256').update(value).digest()

export async function POST(request: Request) {
  const config = dashboardConfig()
  const token = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !discordBotToken || !token || token.length < 32) return new Response(null, { status: 503 })
  if (!timingSafeEqual(hash('Bearer ' + token), hash(request.headers.get('authorization') || '')))
    return new Response(null, { status: 401 })
  const parsed = await readSettingsRequest(request, 160 * 1024)
  if ('error' in parsed) return new Response(null, { status: parsed.error === 'request_too_large' ? 413 : 400 })
  const { guildId, changes } = parsed.body
  const batch = parseVoiceAttendance(changes)
  if (!batch) return new Response(null, { status: 400 })

  try {
    const levels = (await readCommunitySettings(config, guildId))?.levels
    if (!levels?.voiceEnabled) return Response.json({ credited: 0, enabled: false })
    const allowed = new Map(batch.attendees.filter(member => canEarnLightAt(levels, member.channelId, member.parentId, member.roles))
      .map(member => [member.userId, member]))
    const awarded = await awardVoiceXp(config, guildId, [...allowed.keys()], batch.minute, levels.voiceXpPerMinute)
    // Each credited minute also counts toward Spectrum and server goals.
    await bumpActivity(config, guildId, 'voice', awarded.map(award => award.userId)).catch(() => console.error('Prism could not count voice minutes.'))
    const bot = { discordBotId: config.clientId, discordBotToken }
    const rt: Runtime = { config, botId: bot.discordBotId, origin: config.origin, discord: (path, init) => discordFetch(bot, path, init) }
    const queue = awarded.values()
    const applyNext = async () => {
      for (const award of queue) {
        const member = allowed.get(award.userId)
        if (member) await applyLightLevel(rt, guildId, guildId, member, levels, award, null).catch(() => {
          console.error('Prism could not apply a voice level reward.')
        })
      }
    }
    await Promise.all([applyNext(), applyNext(), applyNext(), applyNext()])
    return Response.json({ credited: awarded.length, enabled: true })
  } catch {
    return new Response(null, { status: 502 })
  }
}
