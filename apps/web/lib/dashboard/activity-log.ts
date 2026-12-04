import 'server-only'
import type { DashboardConfig } from './config'
import { database } from './database'
import { activityGroups, type ActivityFilters } from './activity-filters'

type ActivityEntry = { id: string; eventType: string; actorId: string | null; createdAt: string }
const pageSize = 25

export async function readActivityPage(config: DashboardConfig, guildId: string, filter: ActivityFilters) {
  const sql = database(config)
  const prefixes = [...activityGroups[filter.group].prefixes]
  const rows = await sql<ActivityEntry[]>`
    select a.id::text, a.event_type as "eventType", a.actor_id as "actorId", a.created_at as "createdAt"
    from prism.audit_logs a
    where a.guild_id = ${guildId} and a.created_at >= now() - make_interval(days => ${filter.days}::int)
      ${filter.actorId ? sql`and a.actor_id = ${filter.actorId}` : sql``}
      ${prefixes.length ? sql`and split_part(a.event_type, '.', 1) = any(${prefixes}::text[])` : sql``}
      ${filter.before ? sql`and (a.created_at, a.id) < (
        select created_at, id from prism.audit_logs where guild_id = ${guildId} and id = ${filter.before}::bigint
      )` : sql``}
    order by a.created_at desc, a.id desc
    limit ${pageSize + 1}
  `.signal(AbortSignal.timeout(4_000))
  const entries = rows.slice(0, pageSize)
  return { entries, next: rows.length > pageSize ? entries.at(-1)?.id ?? null : null }
}
