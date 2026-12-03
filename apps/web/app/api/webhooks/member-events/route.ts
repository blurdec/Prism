import { after } from 'next/server'
import { recordMemberActivity } from '@/lib/dashboard/member-activity'
import { createHash, timingSafeEqual } from 'node:crypto'
import { dashboardConfig } from '@/lib/dashboard/config'
import { readSettingsRequest } from '@/lib/dashboard/settings-request'
import { readGreetings } from '@/lib/greetings/database'
import { greetingPayload } from '@/lib/greetings/template'
import { discordFetch } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const runtime = 'nodejs'

function hash(value: string) {
  return createHash('sha256').update(value).digest()
}

export async function POST(request: Request) {
  const config = dashboardConfig()
  const token = process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim()
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!config || !token || token.length < 32 || !discordBotToken) return new Response(null, { status: 503 })
  if (!timingSafeEqual(hash('Bearer ' + token), hash(request.headers.get('authorization') || '')))
    return new Response(null, { status: 401 })
  const parsed = await readSettingsRequest(request, 4096)
  if ('error' in parsed) return new Response(null, { status: parsed.error === 'request_too_large' ? 413 : 400 })
  const { guildId, changes: event } = parsed.body
  if (!isRecord(event) || (event.kind !== 'join' && event.kind !== 'leave')
    || typeof event.id !== 'string' || !/^[a-z0-9:-]{1,96}$/.test(event.id)
    || !isSnowflake(event.userId) || typeof event.username !== 'string' || event.username.length > 100
    || typeof event.server !== 'string' || event.server.length > 100 || typeof event.bot !== 'boolean'
    || typeof event.count !== 'number' || !Number.isSafeInteger(event.count) || event.count < 0 || event.count > 2_147_483_647
    || typeof event.avatar !== 'string' || !/^https:\/\/cdn\.discordapp\.com\/(?:avatars|embed\/avatars)\/[a-zA-Z0-9_/.-]+$/.test(event.avatar))
    return new Response(null, { status: 400 })

  const activity = { id: event.id, kind: event.kind, count: event.count } as const
  after(async () => {
    try {
      await recordMemberActivity(config, guildId, activity)
    } catch {
      console.error('Prism could not record a member activity event.')
    }
  })

  const member = { userId: event.userId, username: event.username, server: event.server, count: event.count, avatar: event.avatar }
  const bot = { discordBotId: config.clientId, discordBotToken }
  try {
    const rules = await readGreetings(config, guildId, event.kind === 'leave' ? 'goodbye' : undefined)
    const active = rules.filter(rule => rule.enabled && (!event.bot || rule.includeBots)
      && (event.kind === 'leave' || rule.kind !== 'goodbye'))
    const results = await Promise.allSettled(active.map(async rule => {
      let channelId = rule.channelId
      if (rule.kind === 'welcome-dm') {
        const dm = await discordFetch(bot, '/users/@me/channels', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient_id: member.userId }),
        })
        if (!dm.ok) return dm.status
        const channel: unknown = await dm.json()
        if (!isRecord(channel) || !isSnowflake(channel.id)) return 502
        channelId = channel.id
      }
      const nonce = hash([guildId, rule.kind, event.id].join(':')).toString('hex').slice(0, 24)
      const sent = await discordFetch(bot, '/channels/' + channelId + '/messages', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(greetingPayload(rule, member, nonce)),
      })
      return sent.status
    }))
    // Closed DMs and removed channel permissions are terminal for the individual delivery.
    const retryable = results.some(item => item.status === 'rejected' || item.value >= 500 || item.value === 429)
    return new Response(null, { status: retryable ? 502 : 204 })
  } catch {
    return new Response(null, { status: 502 })
  }
}
