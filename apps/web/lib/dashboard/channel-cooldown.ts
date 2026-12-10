import 'server-only'
import type { ISql } from 'postgres'
import { dashboardConfig } from './config'
import { database } from './database'

export async function reserveChannelRename(channelId: string, sql?: ISql) {
  if (!sql) {
    const config = dashboardConfig()
    if (!config) return null
    sql = database(config)
  }
  const [row] = await sql`
    with expired as (
      delete from prism_dashboard.channel_rename_cooldowns
      where next_at < now() - interval '1 day' and channel_id <> ${channelId}
    )
    insert into prism_dashboard.channel_rename_cooldowns as cooldown (channel_id, next_at)
    values (${channelId}, now() + interval '10 minutes')
    on conflict (channel_id) do update set next_at = excluded.next_at
    where cooldown.next_at <= now()
    returning channel_id
  `.signal(AbortSignal.timeout(3_000))
  return !!row
}
