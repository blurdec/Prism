import 'server-only'
import type { DashboardConfig } from './config'
import { database } from './database'
import type { TicketInsights, TicketRange } from './insights'

export async function readTicketInsights(config: DashboardConfig, guildId: string, range: TicketRange) {
  const sql = database(config)
  const [result] = await sql<TicketInsights[]>`
    with bounds as (
      select (now() at time zone 'UTC')::date - (${range}::int - 1) as first_day
    ), days as (
      select first_day + offset_day as day from bounds cross join generate_series(0, ${range}::int - 1) offset_day
    ), opened as (
      select (created_at at time zone 'UTC')::date as day, count(*)::int as count
      from prism.tickets, bounds
      where guild_id = ${guildId} and owner_id is not null and created_at >= first_day::timestamp at time zone 'UTC'
        and created_at <= now()
      group by 1
    ), closed as (
      select (closed_at at time zone 'UTC')::date as day,
        extract(epoch from closed_at - created_at) as seconds
      from prism.tickets, bounds
      where guild_id = ${guildId} and owner_id is not null and status = 'closed'
        and closed_at >= first_day::timestamp at time zone 'UTC' and closed_at <= now()
    ), closed_daily as (
      select day, count(*)::int as count from closed group by day
    ), backlog as (
      select count(*) filter (where status = 'open')::int as unassigned,
        count(*) filter (where status = 'claimed')::int as claimed
      from prism.tickets
      where guild_id = ${guildId} and owner_id is not null and status <> 'closed'
    )
    select backlog.*,
      (select percentile_cont(0.5) within group (order by seconds::float8)
       from closed where seconds >= 0) as "medianResolutionSeconds",
      (select jsonb_agg(jsonb_build_object(
        'day', to_char(days.day, 'YYYY-MM-DD'), 'opened', coalesce(opened.count, 0), 'closed', coalesce(closed_daily.count, 0)
      ) order by days.day)
       from days left join opened using (day) left join closed_daily using (day)) as days
    from backlog
  `.signal(AbortSignal.timeout(4_000))
  if (!result) throw new Error('Ticket report returned no result.')
  return result
}
