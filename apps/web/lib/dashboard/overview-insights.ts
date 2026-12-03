import type { DashboardData } from '@/types/dashboard'

export type DeliveryState = 'pending' | 'sending' | 'sent' | 'failed' | 'uncertain'
export type AdminChange = { id: string; actorId: string; eventType: string; createdAt: string }
export type AccountDelivery = { platform: string; source: string; enabled: boolean; state: DeliveryState | null; updatedAt: string | null }

// Minimal tagged-template contract satisfied by `postgres` so readers can be tested without a database.
export type SqlTag = <T>(strings: TemplateStringsArray, ...values: unknown[]) => PromiseLike<T[]>

const adminEventFilter = '^(dashboard|moderation|decorator|automod|settings)\\.'

export async function readAdminChanges(sql: SqlTag, guildId: string, limit = 5): Promise<AdminChange[]> {
  const rows = await sql<{ id: string; actor_id: string; event_type: string; created_at: string | Date }>`
    select id::text, actor_id::text, event_type, created_at
    from neon.audit_logs
    where guild_id = ${guildId}::neon.snowflake and actor_id is not null and event_type ~ ${adminEventFilter}
    order by created_at desc, id desc limit ${Math.max(1, Math.min(5, limit))}
  `
  return rows.map(row => ({
    id: row.id, actorId: row.actor_id, eventType: row.event_type,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
  }))
}

/**
 * Latest delivery per configured account, read from the queue the dispatcher uses (prism_notifications).
 * neon.social_alerts is a legacy view over prism.social_alerts that the dispatcher never reads, so it is not used here.
 */
export async function readAccountDeliveries(sql: SqlTag, guildId: string): Promise<AccountDelivery[]> {
  const rows = await sql<{ platform: string; source: string; enabled: boolean; state: DeliveryState | null; updated_at: string | Date | null }>`
    select 'twitch' as platform, r.twitch_login as source, r.enabled, d.state, d.updated_at
    from prism_notifications.twitch_rules r
    left join lateral (
      select state, updated_at from prism_notifications.twitch_deliveries
      where guild_id = r.guild_id and broadcaster_id = r.broadcaster_id and channel_id = r.channel_id
      order by updated_at desc, stream_id desc limit 1
    ) d on true
    where r.guild_id = ${guildId}
    union all
    select r.platform, r.source, r.enabled, d.state, d.updated_at
    from prism_notifications.external_rules r
    left join lateral (
      select state, updated_at from prism_notifications.external_deliveries
      where guild_id = r.guild_id and platform = r.platform and source = r.source and channel_id = r.channel_id
      order by updated_at desc, stream_id desc limit 1
    ) d on true
    where r.guild_id = ${guildId}
    order by 5 desc nulls last, 1, 2
    limit 25
  `
  return rows.map(row => ({
    platform: row.platform, source: row.source, enabled: row.enabled, state: row.state,
    updatedAt: row.updated_at === null ? null : new Date(row.updated_at).toISOString(),
  }))
}

export type Loaded<T> = { state: 'ready'; value: T } | { state: 'unconfigured' } | { state: 'unavailable' }

export type OverviewInsights = { adminChanges: Loaded<AdminChange[]>; deliveries: Loaded<AccountDelivery[]> }

/**
 * Loads Overview data only for a guild the signed-in viewer manages (checked server-side from Discord OAuth).
 * Returns null for any other guild so no query runs.
 */
export async function loadOverviewInsights(data: Pick<DashboardData, 'viewer' | 'guilds' | 'selectedGuild'>, sql: SqlTag | null): Promise<OverviewInsights | null> {
  const guildId = data.selectedGuild?.id
  if (!data.viewer || !guildId || !data.guilds.some(guild => guild.id === guildId)) return null
  if (!sql) return { adminChanges: { state: 'unconfigured' }, deliveries: { state: 'unconfigured' } }
  const settle = async <T>(read: Promise<T>): Promise<Loaded<T>> => {
    try { return { state: 'ready', value: await read } } catch { return { state: 'unavailable' } }
  }
  const [adminChanges, deliveries] = await Promise.all([settle(readAdminChanges(sql, guildId)), settle(readAccountDeliveries(sql, guildId))])
  return { adminChanges, deliveries }
}

export function deliverySummary(rows: AccountDelivery[]) {
  return {
    activeAccounts: rows.filter(row => row.enabled).length,
    sent: rows.filter(row => row.state === 'sent').length,
    failed: rows.filter(row => row.state === 'failed' || row.state === 'uncertain').length,
  }
}
