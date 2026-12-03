import 'server-only'
import { createHash } from 'node:crypto'
import type { DashboardConfig } from './config'
import { database } from './database'

type MemberActivityDay = { date: string; joined: number; left: number; members: number }

export async function recordMemberActivity(config: DashboardConfig, guildId: string, event: {
  id: string; kind: 'join' | 'leave'; count: number
}) {
  const sql = database(config)
  const key = createHash('sha256').update(event.kind + ':' + event.id).digest('hex')
  await sql`
    with expired as (
      delete from prism_greetings.member_activity where guild_id = ${guildId}
        and received_at < now() - interval '45 days'
    )
    insert into prism_greetings.member_activity (guild_id, event_key, kind, member_count)
    values (${guildId}, ${key}, ${event.kind}, ${event.count})
    on conflict (guild_id, event_key) do nothing
  `.signal(AbortSignal.timeout(2_500))
}

export async function readMemberActivity(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<MemberActivityDay[]>`
    select to_char(received_at at time zone 'UTC', 'YYYY-MM-DD') as date,
      count(*) filter (where kind = 'join')::int as joined,
      count(*) filter (where kind = 'leave')::int as left,
      (array_agg(member_count order by received_at desc, event_key desc))[1] as members
    from prism_greetings.member_activity
    where guild_id = ${guildId} and received_at >= date_trunc('day', now(), 'UTC') - interval '6 days'
    group by 1 order by 1
  `.signal(AbortSignal.timeout(3_000))
}
