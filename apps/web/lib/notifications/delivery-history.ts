import 'server-only'
import type { NotificationBaseConfig } from './config'
import { notificationDatabase } from './database'
import type { NotificationPlatform } from './platforms'

type LatestDelivery = { source: string; state: 'pending' | 'sending' | 'sent' | 'failed' | 'uncertain'; updatedAt: string }

export async function readLatestDeliveries(config: NotificationBaseConfig, guildId: string, platform: NotificationPlatform) {
  const sql = notificationDatabase(config)
  if (platform === 'twitch') return sql<LatestDelivery[]>`
    select r.twitch_login as source, delivered.state, delivered.updated_at as "updatedAt"
    from prism_notifications.twitch_rules r
    cross join lateral (
      select d.state, d.updated_at from prism_notifications.twitch_deliveries d
      where d.guild_id = r.guild_id and d.broadcaster_id = r.broadcaster_id and d.channel_id = r.channel_id
      order by d.updated_at desc, d.stream_id desc limit 1
    ) delivered
    where r.guild_id = ${guildId}
  `

  return sql<LatestDelivery[]>`
    select r.source, delivered.state, delivered.updated_at as "updatedAt"
    from prism_notifications.external_rules r
    cross join lateral (
      select d.state, d.updated_at from prism_notifications.external_deliveries d
      where d.guild_id = r.guild_id and d.platform = r.platform and d.source = r.source and d.channel_id = r.channel_id
      order by d.updated_at desc, d.stream_id desc limit 1
    ) delivered
    where r.guild_id = ${guildId} and r.platform = ${platform}
  `
}
