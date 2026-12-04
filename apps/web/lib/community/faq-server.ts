import 'server-only'
import { createHash } from 'node:crypto'
import { database } from '@/lib/dashboard/database'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { faqPayload, type FaqDraft, type PublishedFaq } from './faq'

const timeout = () => AbortSignal.timeout(3_000)

export async function readFaq(config: DashboardConfig, guildId: string) {
  const [panel] = await database(config)<PublishedFaq[]>`
    select channel_id as "channelId", message_id as "messageId", entries, published_at::text as "publishedAt"
    from prism_community.faq_panels where guild_id = ${guildId}
  `.signal(timeout())
  return panel ?? null
}

export async function publishFaq(config: DashboardConfig, bot: DiscordBotConfig, guildId: string, draft: FaqDraft) {
  const sql = database(config)
  return sql.begin(async tx => {
    const [lock] = await tx<{ acquired: boolean }[]>`
      select pg_try_advisory_xact_lock(hashtextextended('prism:faq:' || ${guildId}, 0)) as acquired
    `.signal(timeout())
    if (!lock?.acquired) return { status: 409 } as const
    const [existing] = await tx<{ channelId: string; messageId: string }[]>`
      select channel_id as "channelId", message_id as "messageId" from prism_community.faq_panels where guild_id = ${guildId}
    `.signal(timeout())

    const payload = faqPayload(draft.entries)
    const path = '/channels/' + draft.channelId + '/messages'
    const headers = { 'Content-Type': 'application/json' }
    let messageId: string | null = null
    if (existing?.channelId === draft.channelId) {
      const edited = await discordFetch(bot, path + '/' + existing.messageId, {
        method: 'PATCH', headers, body: JSON.stringify(payload),
      })
      if (edited.ok) messageId = existing.messageId
      await edited.body?.cancel().catch(() => {})
      if (!edited.ok && edited.status !== 404) return { status: edited.status } as const
    }
    if (!messageId) {
      const nonce = createHash('sha256').update(JSON.stringify([guildId, draft, existing?.messageId ?? null])).digest('hex').slice(0, 24)
      const posted = await discordFetch(bot, path, {
        method: 'POST', headers, body: JSON.stringify({ ...payload, nonce, enforce_nonce: true }),
      })
      if (!posted.ok) {
        await posted.body?.cancel().catch(() => {})
        return { status: posted.status } as const
      }
      const message: unknown = await posted.json().catch(() => null)
      if (!isRecord(message) || !isSnowflake(message.id)) return { status: 502 } as const
      messageId = message.id
    }

    const [panel] = await tx<PublishedFaq[]>`
      insert into prism_community.faq_panels (guild_id, channel_id, message_id, entries)
      values (${guildId}, ${draft.channelId}, ${messageId}, ${sql.json(draft.entries)})
      on conflict (guild_id) do update set channel_id = excluded.channel_id, message_id = excluded.message_id,
        entries = excluded.entries, published_at = now()
      returning channel_id as "channelId", message_id as "messageId", entries, published_at::text as "publishedAt"
    `.signal(timeout())
    if (!panel) throw new Error('Could not store the FAQ panel.')
    return { status: 200, panel, moved: !!existing && existing.channelId !== draft.channelId } as const
  })
}
