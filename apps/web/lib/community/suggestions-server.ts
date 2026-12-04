import 'server-only'
import { createHash } from 'node:crypto'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import { suggestionPanelPayload } from './suggestion-signing'
import { type Suggestion, type SuggestionPanel, type SuggestionState } from './suggestions'

const timeout = () => AbortSignal.timeout(3_000)
export const suggestionPageSize = 25

export async function readSuggestionPanel(config: DashboardConfig, guildId: string) {
  const [panel] = await database(config)<SuggestionPanel[]>`
    select channel_id as "channelId", message_id as "messageId"
    from prism_community.suggestion_panels where guild_id = ${guildId}
  `.signal(timeout())
  return panel ?? null
}

export async function publishSuggestionPanel(config: DashboardConfig, bot: DiscordBotConfig, guildId: string, channelId: string) {
  return database(config).begin(async tx => {
    const [lock] = await tx<{ acquired: boolean }[]>`
      select pg_try_advisory_xact_lock(hashtextextended('prism:suggestions-panel:' || ${guildId}, 0)) as acquired
    `.signal(timeout())
    if (!lock?.acquired) return { status: 409 } as const
    const [existing] = await tx<SuggestionPanel[]>`
      select channel_id as "channelId", message_id as "messageId"
      from prism_community.suggestion_panels where guild_id = ${guildId}
    `.signal(timeout())
    const payload = suggestionPanelPayload(config.sessionSecret, guildId)
    const path = '/channels/' + channelId + '/messages'
    const headers = { 'Content-Type': 'application/json' }
    let messageId: string | null = null
    if (existing?.channelId === channelId) {
      const edited = await discordFetch(bot, path + '/' + existing.messageId, {
        method: 'PATCH', headers, body: JSON.stringify(payload),
      })
      await edited.body?.cancel().catch(() => {})
      if (edited.ok) messageId = existing.messageId
      else if (edited.status !== 404) return { status: edited.status } as const
    }
    if (!messageId) {
      const nonce = createHash('sha256').update(JSON.stringify([guildId, channelId, existing?.messageId ?? null])).digest('hex').slice(0, 24)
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
    await tx`
      insert into prism_community.suggestion_panels (guild_id, channel_id, message_id)
      values (${guildId}, ${channelId}, ${messageId})
      on conflict (guild_id) do update set channel_id = excluded.channel_id, message_id = excluded.message_id
    `.signal(timeout())
    return { status: 200, panel: { channelId, messageId }, moved: !!existing && existing.channelId !== channelId } as const
  })
}

type Submission = {
  guildId: string; channelId: string; panelId: string; memberId: string; interactionId: string; content: string
}

export async function submitSuggestion(config: DashboardConfig, input: Submission) {
  const { guildId, channelId, panelId, memberId, interactionId, content } = input
  return database(config).begin(async tx => {
    const [panel] = await tx`
      select guild_id from prism_community.suggestion_panels
      where guild_id = ${guildId} and channel_id = ${channelId} and message_id = ${panelId}
      for share
    `.signal(timeout())
    if (!panel) return 'retired' as const
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:suggestion:' || ${guildId} || ':' || ${memberId}, 0))`.signal(timeout())
    const [existing] = await tx`
      select interaction_id from prism_community.suggestions
      where guild_id = ${guildId} and interaction_id = ${interactionId} and member_id = ${memberId}
    `.signal(timeout())
    if (existing) return 'saved' as const
    const [recent] = await tx`
      select interaction_id from prism_community.suggestions where guild_id = ${guildId} and member_id = ${memberId}
        and created_at >= now() - interval '1 minute'
      limit 1
    `.signal(timeout())
    if (recent) return 'cooldown' as const
    const [saved] = await tx`
      insert into prism_community.suggestions (guild_id, interaction_id, member_id, content)
      values (${guildId}, ${interactionId}, ${memberId}, ${content})
      on conflict do nothing returning interaction_id
    `.signal(timeout())
    return saved ? 'saved' as const : 'retired' as const
  })
}

export async function listSuggestions(config: DashboardConfig, guildId: string, status: SuggestionState, page: number) {
  const rows = await database(config)<Suggestion[]>`
    select interaction_id as id, member_id as "memberId", content, status, note, created_at::text as "createdAt"
    from prism_community.suggestions where guild_id = ${guildId} and status = ${status}
    order by created_at desc, interaction_id desc
    offset ${(page - 1) * suggestionPageSize} limit ${suggestionPageSize + 1}
  `.signal(timeout())
  return { entries: rows.slice(0, suggestionPageSize), hasMore: rows.length > suggestionPageSize }
}

export async function reviewSuggestion(config: DashboardConfig, guildId: string, id: string, reviewerId: string, status: 'accepted' | 'rejected', note: string) {
  const [reviewed] = await database(config)`
    update prism_community.suggestions set status = ${status}, note = nullif(${note}, ''), reviewer_id = ${reviewerId}, reviewed_at = now()
    where guild_id = ${guildId} and interaction_id = ${id} and status = 'pending'
    returning interaction_id
  `.signal(timeout())
  return !!reviewed
}

export async function listMySuggestions(config: DashboardConfig, guildId: string, memberId: string) {
  return database(config)<Pick<Suggestion, 'content' | 'status' | 'note'>[]>`
    select left(content, 100) as content, status, note from prism_community.suggestions
    where guild_id = ${guildId} and member_id = ${memberId}
    order by created_at desc, interaction_id desc limit 3
  `.signal(timeout())
}
