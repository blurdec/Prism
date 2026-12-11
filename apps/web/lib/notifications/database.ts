import 'server-only'
import { databaseTls, runtimeDatabaseUrl } from '../supabase/database-tls'
import postgres from 'postgres'
import type { NotificationBaseConfig, NotificationConfig } from './config'
import type { NotificationRule, NotificationRuleInput, NotificationTemplate } from './template'

let connection: ReturnType<typeof postgres> | undefined

export function notificationDatabase(config: NotificationBaseConfig) {
  connection ??= postgres(runtimeDatabaseUrl(config.databaseUrl), {
    prepare: false,
    fetch_types: false,
    max: 2,
    max_pipeline: 1,
    idle_timeout: 15,
    connect_timeout: 2,
    queue_timeout: 2,
    query_timeout: 2,
    ssl: databaseTls(new URL(config.databaseUrl).hostname),
  })
  return connection
}

/** Enabled live-alert accounts per platform, for the go-live check. */
export async function readAlertCounts(config: NotificationBaseConfig, guildId: string) {
  const sql = notificationDatabase(config)
  const [row] = await sql<{ twitch: number; youtube: number; tiktok: number; rss: number }[]>`
    select (select count(*)::int from prism_notifications.twitch_rules where guild_id = ${guildId} and enabled) as twitch,
      (select count(*)::int from prism_notifications.external_rules where guild_id = ${guildId} and enabled and platform = 'youtube') as youtube,
      (select count(*)::int from prism_notifications.external_rules where guild_id = ${guildId} and enabled and platform = 'tiktok') as tiktok,
      (select count(*)::int from prism_notifications.external_rules where guild_id = ${guildId} and enabled and platform = 'rss') as rss
  `
  return row ?? { twitch: 0, youtube: 0, tiktok: 0, rss: 0 }
}

export async function readNotificationRules(config: NotificationBaseConfig, guildId: string) {
  const sql = notificationDatabase(config)
  return sql<NotificationRule[]>`
    select guild_id as "guildId", channel_id as "channelId", broadcaster_id as "broadcasterId",
      twitch_login as "twitchLogin", enabled, template, subscription_status as "subscriptionStatus"
    from prism_notifications.twitch_rules where guild_id = ${guildId} order by twitch_login
  `
}

export async function saveNotificationRule(
  config: NotificationBaseConfig, rule: NotificationRuleInput, broadcasterId: string,
  subscription: { id: string; status: string } | null, createOnly: boolean,
) {
  const sql = notificationDatabase(config)
  const [saved] = await sql<NotificationRule[]>`
    insert into prism_notifications.twitch_rules
      (guild_id, channel_id, broadcaster_id, twitch_login, enabled, template, subscription_id, subscription_status)
    values (${rule.guildId}, ${rule.channelId}, ${broadcasterId}, ${rule.twitchLogin},
      ${rule.enabled}, ${sql.json(rule.template)}::jsonb, ${subscription?.id ?? null}, ${subscription?.status ?? null})
    on conflict (guild_id, twitch_login) do update set
      channel_id = excluded.channel_id, broadcaster_id = excluded.broadcaster_id,
      enabled = excluded.enabled, template = excluded.template,
      subscription_id = excluded.subscription_id, subscription_status = excluded.subscription_status, updated_at = now()
    where not ${createOnly}
    returning guild_id as "guildId", channel_id as "channelId", broadcaster_id as "broadcasterId",
      twitch_login as "twitchLogin", enabled, template, subscription_status as "subscriptionStatus"
  `
  return saved ?? null
}

export async function deleteNotificationRule(config: NotificationBaseConfig, guildId: string, login: string) {
  const sql = notificationDatabase(config)
  await sql`
    with removed as (
      delete from prism_notifications.twitch_rules where guild_id = ${guildId} and twitch_login = ${login}
      returning guild_id, broadcaster_id
    )
    update prism_notifications.twitch_deliveries d set state = 'failed', updated_at = now()
    from removed where d.guild_id = removed.guild_id and d.broadcaster_id = removed.broadcaster_id and d.state = 'pending'
  `
}

type TwitchEvent = {
  id: string; streamId: string; subscriptionId: string; broadcasterId: string; broadcasterLogin: string; broadcasterName: string
}

export async function enqueueTwitchEvent(config: NotificationConfig, event: TwitchEvent) {
  const sql = notificationDatabase(config)
  await sql`
    with active_rules as (
      update prism_notifications.twitch_rules set subscription_status = 'enabled'
      where subscription_id = ${event.subscriptionId} and broadcaster_id = ${event.broadcasterId} and enabled
        and subscription_status in ('enabled', 'webhook_callback_verification_pending')
      returning guild_id, channel_id
    )
    insert into prism_notifications.twitch_deliveries
      (guild_id, channel_id, event_id, stream_id, subscription_id, broadcaster_id, broadcaster_login, broadcaster_name)
    select guild_id, channel_id, ${event.id}, ${event.streamId}, ${event.subscriptionId}, ${event.broadcasterId},
      ${event.broadcasterLogin}, ${event.broadcasterName} from active_rules
    on conflict do nothing
  `
}

export async function revokeTwitchSubscription(config: NotificationConfig, id: string, broadcasterId: string, status: string) {
  const sql = notificationDatabase(config)
  await sql`
    update prism_notifications.twitch_rules set subscription_status = ${status}
    where subscription_id = ${id} and broadcaster_id = ${broadcasterId}
  `
}

export type TwitchDelivery = {
  guildId: string; streamId: string; subscriptionId: string; channelId: string; broadcasterId: string;
  broadcasterLogin: string; broadcasterName: string; attempts: number
}

export async function claimTwitchDeliveries(config: NotificationConfig, limit: number) {
  const sql = notificationDatabase(config)
  return sql<TwitchDelivery[]>`
    with batch as (
      select guild_id, stream_id
      from prism_notifications.twitch_deliveries
      where state = 'pending' and available_at <= now() and expires_at > now()
      order by available_at, guild_id, stream_id
      limit ${limit} for update skip locked
    )
    update prism_notifications.twitch_deliveries d
    set state = 'sending', attempts = d.attempts + 1, updated_at = now()
    from batch where d.guild_id = batch.guild_id and d.stream_id = batch.stream_id
    returning d.guild_id as "guildId", d.stream_id as "streamId", d.channel_id as "channelId",
      d.subscription_id as "subscriptionId", d.broadcaster_id as "broadcasterId",
      d.broadcaster_login as "broadcasterLogin", d.broadcaster_name as "broadcasterName", d.attempts
  `
}

export async function readDeliveryTemplate(config: NotificationConfig, delivery: TwitchDelivery) {
  const sql = notificationDatabase(config)
  const [result] = await sql<{ template: NotificationTemplate }[]>`
    select template from prism_notifications.twitch_rules
    where guild_id = ${delivery.guildId} and channel_id = ${delivery.channelId} and subscription_id = ${delivery.subscriptionId}
      and broadcaster_id = ${delivery.broadcasterId} and enabled and subscription_status = 'enabled'
  `
  return result?.template ?? null
}

export type TwitchDeliveryResult = { state: 'sent'; discordMessageId: string }
  | { state: 'pending'; retryAfter: number } | { state: 'failed' | 'uncertain' }

export async function finishTwitchDelivery(config: NotificationConfig, delivery: TwitchDelivery, result: TwitchDeliveryResult) {
  const sql = notificationDatabase(config)
  await sql`
    update prism_notifications.twitch_deliveries
    set state = ${result.state}, discord_message_id = ${result.state === 'sent' ? result.discordMessageId : null},
      available_at = now() + ${result.state === 'pending' ? result.retryAfter : 0}::double precision * interval '1 second',
      updated_at = now()
    where guild_id = ${delivery.guildId} and stream_id = ${delivery.streamId} and state = 'sending'
      and attempts = ${delivery.attempts}
  `
}

export async function retireTwitchDeliveries(config: NotificationConfig) {
  const sql = notificationDatabase(config)
  await sql`
    update prism_notifications.twitch_deliveries
    set state = case when state = 'sending' then 'uncertain' else 'failed' end, updated_at = now()
    where (state = 'sending' and updated_at < now() - interval '10 minutes')
       or (state = 'pending' and expires_at <= now())
  `
  await sql`
    delete from prism_notifications.twitch_deliveries
    where state in ('sent', 'failed', 'uncertain') and updated_at < now() - interval '14 days'
  `
}
