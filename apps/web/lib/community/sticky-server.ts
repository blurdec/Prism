import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'
import type { Runtime } from './runtime'
import { stickyPayload, type StickyChange } from './sticky'

const timeout = () => AbortSignal.timeout(3000)

export type StickyRule = { channelId: string; cooldownSeconds: number }
export type StickySettings = StickyRule & { content: string; messageId: string | null; lastError: number | null; expiresAt: Date | null; expired: boolean }

export async function readStickyRules(config: DashboardConfig, guildId: string) {
  return database(config)<StickyRule[]>`
    select channel_id as "channelId", cooldown_seconds as "cooldownSeconds"
    from prism_community.sticky_messages where guild_id = ${guildId} and content is not null
      and (expires_at is null or expires_at > now())
  `.signal(timeout())
}

export async function readStickySettings(config: DashboardConfig, guildId: string) {
  return database(config)<StickySettings[]>`
    select channel_id as "channelId", cooldown_seconds as "cooldownSeconds", content,
      message_id as "messageId", last_error as "lastError", expires_at as "expiresAt",
      coalesce(expires_at <= now(), false) as expired
    from prism_community.sticky_messages where guild_id = ${guildId} and content is not null
  `.signal(timeout())
}

export async function saveSticky(config: DashboardConfig, guildId: string, guildName: string, change: StickyChange) {
  const sql = database(config)
  if (change.content === null) {
    await sql`update prism_community.sticky_messages set content = null, expires_at = null
      where guild_id = ${guildId} and channel_id = ${change.channelId}`.signal(timeout())
    return
  }
  await sql`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
      on conflict (guild_id) do nothing
    )
    insert into prism_community.sticky_messages (guild_id, channel_id, content, cooldown_seconds, expires_at)
    values (${guildId}, ${change.channelId}, ${change.content}, ${change.cooldownSeconds}, ${change.expiresAt ?? null}::timestamptz)
    on conflict (guild_id, channel_id) do update set content = excluded.content, cooldown_seconds = excluded.cooldown_seconds,
      expires_at = case when ${change.expiresAt !== undefined} then excluded.expires_at else sticky_messages.expires_at end
  `.signal(timeout())
}

export async function repostSticky(rt: Runtime, guildId: string, channelId: string, sourceId: string) {
  const sql = database(rt.config)
  // A retry or another worker can only claim a newer event once the channel cooldown has elapsed.
  const [claim] = await sql<{ content: string; messageId: string | null }[]>`
    update prism_community.sticky_messages
    set next_at = now() + make_interval(secs => cooldown_seconds), source_id = ${sourceId}::numeric
    where guild_id = ${guildId} and channel_id = ${channelId} and content is not null and next_at <= now()
      and (expires_at is null or expires_at > now())
      and (source_id is null or source_id < ${sourceId}::numeric)
    returning content, message_id as "messageId"
  `.signal(timeout())
  if (!claim) return

  const path = '/channels/' + channelId + '/messages'
  const response = await rt.discord(path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(stickyPayload(claim.content, sourceId)),
  }).catch(() => null)
  const sent: unknown = response?.ok ? await response.json().catch(() => null) : null
  if (response && !response.ok) await response.body?.cancel().catch(() => {})
  const messageId = isRecord(sent) && isSnowflake(sent.id) ? sent.id : null
  const error = messageId ? null : response && !response.ok ? response.status : 502
  const saved = await sql`
    update prism_community.sticky_messages
    set message_id = coalesce(${messageId}, message_id), last_error = ${error}
    where guild_id = ${guildId} and channel_id = ${channelId} and source_id = ${sourceId}::numeric
    returning channel_id
  `.signal(timeout())

  if (saved.length && messageId && claim.messageId && claim.messageId !== messageId) {
    const previous = await rt.discord(path + '/' + claim.messageId, { method: 'DELETE' })
    await previous.body?.cancel().catch(() => {})
    if (!previous.ok && previous.status !== 404) console.warn('Prism could not remove the previous sticky message.')
  }
}
