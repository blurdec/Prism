import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import type { AuditEntry } from './engine'
import { readSafety, type SafetyModule, type SafetySettings } from './settings'
import { caseTypeFor, type CaseFilters } from './cases'
import type { ModAction } from './mod-commands'

// All Wave 1 data uses existing tables: settings in prism.guilds.settings_json, cases and log
// metadata in prism.audit_logs (which the Activity log already reads), joins in member_activity.

export async function readSafetySettings(config: DashboardConfig, guildId: string): Promise<SafetySettings | null> {
  const sql = database(config)
  const [row] = await sql<{ settings_json: unknown }[]>`
    select settings_json from prism.guilds where guild_id = ${guildId}
  `.signal(AbortSignal.timeout(2_500))
  return row ? readSafety(row.settings_json) : null
}

export async function saveSafetyModule<K extends SafetyModule>(config: DashboardConfig, guildId: string, guildName: string,
  actorId: string, module: K, settings: SafetySettings[K]) {
  const sql = database(config)
  const patch = { [module]: settings }
  await sql`
    with saved as (
      insert into prism.guilds (guild_id, name, settings_json)
      values (${guildId}, ${guildName.slice(0, 100)}, ${sql.json(patch)}::jsonb)
      on conflict (guild_id) do update set settings_json = prism.guilds.settings_json || excluded.settings_json
      returning guild_id
    )
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    select guild_id, ${actorId}, 'dashboard.settings_updated', ${sql.json({ keys: [module] })}::jsonb from saved
  `.signal(AbortSignal.timeout(3_000))
}

// dedupeSeconds skips an identical entry (same type, actor and details) recorded within the window, so a
// retried request does not create a second case.
export async function recordAudit(config: DashboardConfig, guildId: string, guildName: string, entry: AuditEntry,
  retentionDays?: number, dedupeSeconds?: number) {
  const sql = database(config)
  const prefix = entry.eventType.split('.', 1)[0] + '.%'
  await sql`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
      on conflict (guild_id) do nothing
    ), expired as (
      delete from prism.audit_logs where ${retentionDays ?? null}::int is not null and guild_id = ${guildId}
        and event_type like ${prefix} and created_at < now() - make_interval(days => ${retentionDays ?? 0}::int)
    )
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    select ${guildId}, ${entry.actorId}, ${entry.eventType}, ${sql.json(entry.details as never)}::jsonb
    where ${dedupeSeconds ?? null}::int is null or not exists (
      select 1 from prism.audit_logs where guild_id = ${guildId} and event_type = ${entry.eventType}
        and actor_id is not distinct from ${entry.actorId} and details = ${sql.json(entry.details as never)}::jsonb
        and created_at > now() - make_interval(secs => ${dedupeSeconds ?? 0}::int)
    )
  `.signal(AbortSignal.timeout(2_500))
}

export async function recordModerationCase(config: DashboardConfig, guildId: string, guildName: string,
  action: ModAction, actorId: string, source: 'command' | 'dashboard') {
  const type = caseTypeFor(action.action, action.minutes)
  // A successful unban followed by another successful unban implies a fresh ban in between.
  const dedupeSeconds = type === 'unban' ? undefined : 120
  return recordAudit(config, guildId, guildName, { actorId, eventType: 'moderation.' + type,
    details: { targetId: action.userId, reason: action.reason, source, ...(type === 'timeout' && { minutes: action.minutes }) },
  }, undefined, dedupeSeconds).then(() => true, () => false)
}

export async function countRecentJoins(config: DashboardConfig, guildId: string, seconds: number) {
  const sql = database(config)
  const [row] = await sql<{ joins: number }[]>`
    select count(*)::int as joins from prism_greetings.member_activity
    where guild_id = ${guildId} and kind = 'join' and received_at > now() - make_interval(secs => ${seconds}::int)
  `.signal(AbortSignal.timeout(2_000))
  return row?.joins ?? 0
}

// Raid protection marked this member as high risk recently (used to keep "hold flagged joins" when roles arrive later).
export async function flaggedRecently(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const [row] = await sql<{ flagged: boolean }[]>`
    select exists(
      select 1 from prism.audit_logs where guild_id = ${guildId} and event_type = 'raid.flagged'
        and details->>'targetId' = ${userId} and created_at > now() - interval '1 day'
    ) as flagged
  `.signal(AbortSignal.timeout(2_000))
  return row?.flagged === true
}

export type AuditRow = { id: string; actorId: string | null; eventType: string; details: Record<string, unknown>; createdAt: string }

export async function readRecentAudit(config: DashboardConfig, guildId: string, prefixes: string[], limit: number) {
  const sql = database(config)
  return sql<AuditRow[]>`
    select id::text, actor_id as "actorId", event_type as "eventType", details, created_at as "createdAt"
    from prism.audit_logs
    where guild_id = ${guildId} and event_type like any(${prefixes.map(prefix => prefix + '%')}::text[])
    order by created_at desc, id desc limit ${limit}
  `.signal(AbortSignal.timeout(3_000))
}

export async function listCases(config: DashboardConfig, guildId: string, filters: CaseFilters) {
  const sql = database(config)
  const where = sql`guild_id = ${guildId} and event_type like 'moderation.%'
    ${filters.id ? sql`and id = ${filters.id}::bigint` : sql``}
    ${filters.type ? sql`and event_type = ${'moderation.' + filters.type}` : sql``}
    ${filters.targetId ? sql`and details->>'targetId' = ${filters.targetId}` : sql``}
    ${filters.actorId ? sql`and actor_id = ${filters.actorId}` : sql``}`
  const [rows, [total]] = await Promise.all([
    sql<AuditRow[]>`
      select id::text, actor_id as "actorId", event_type as "eventType", details, created_at as "createdAt"
      from prism.audit_logs where ${where}
      order by created_at desc, id desc limit ${filters.pageSize} offset ${(filters.page - 1) * filters.pageSize}
    `.signal(AbortSignal.timeout(3_000)),
    sql<{ count: number }[]>`select count(*)::int as count from prism.audit_logs where ${where}`.signal(AbortSignal.timeout(3_000)),
  ])
  return { cases: rows, total: total?.count ?? 0 }
}

/** Warnings for one member, newest first, plus how many fall inside the last `windowDays`. */
export async function readWarnings(config: DashboardConfig, guildId: string, userId: string, windowDays: number, limit = 10) {
  const sql = database(config)
  const [rows, [count]] = await Promise.all([
    sql<{ id: string; actorId: string | null; reason: string | null; createdAt: string }[]>`
      select id::text, actor_id as "actorId", details->>'reason' as reason, created_at as "createdAt"
      from prism.audit_logs where guild_id = ${guildId} and event_type like 'moderation.%' and event_type = 'moderation.warn' and details->>'targetId' = ${userId}
      order by created_at desc, id desc limit ${limit}
    `.signal(AbortSignal.timeout(3_000)),
    sql<{ total: number; recent: number }[]>`
      select count(*)::int as total, count(*) filter (where created_at > now() - make_interval(days => ${windowDays}::int))::int as recent
      from prism.audit_logs where guild_id = ${guildId} and event_type like 'moderation.%' and event_type = 'moderation.warn' and details->>'targetId' = ${userId}
    `.signal(AbortSignal.timeout(3_000)),
  ])
  return { warnings: rows, total: count?.total ?? 0, recent: count?.recent ?? 0 }
}
