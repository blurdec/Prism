import 'server-only'
import type { NotificationBaseConfig } from './config'
import { notificationDatabase, type TwitchDeliveryResult } from './database'
import type { ExternalLiveEvent, ExternalPlatform, ExternalRule } from './platforms'
import type { NotificationTemplate } from './template'

const ruleColumns = `guild_id as "guildId", platform, source, channel_id as "channelId", enabled, template`

// Until migration 20261205000700 adds the uploads column, rules read and save as before with uploads off.
const missingColumn = (error: unknown) => typeof error === 'object' && error !== null && (error as { code?: unknown }).code === '42703'

export class UploadsUnavailableError extends Error {}

export async function readExternalRules(config: NotificationBaseConfig, guildId: string, platform: ExternalPlatform) {
  const sql = notificationDatabase(config)
  return sql<ExternalRule[]>`
    select ${sql.unsafe(ruleColumns)}, uploads from prism_notifications.external_rules
    where guild_id = ${guildId} and platform = ${platform} order by source
  `.catch(async error => {
    if (!missingColumn(error)) throw error
    const rows = await sql<Omit<ExternalRule, 'uploads'>[]>`
      select ${sql.unsafe(ruleColumns)} from prism_notifications.external_rules
      where guild_id = ${guildId} and platform = ${platform} order by source`
    return rows.map(row => ({ ...row, uploads: false }))
  })
}

export async function saveExternalRule(config: NotificationBaseConfig, rule: ExternalRule, createOnly: boolean) {
  const sql = notificationDatabase(config)
  const withUploads = () => sql<ExternalRule[]>`
    with saved as (
      insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template, uploads)
      values (${rule.guildId}, ${rule.platform}, ${rule.source}, ${rule.channelId},
        ${rule.enabled}, ${sql.json(rule.template)}::jsonb, ${rule.uploads})
      on conflict (guild_id, platform, source) do update
        set channel_id = excluded.channel_id, enabled = excluded.enabled,
          template = excluded.template, uploads = excluded.uploads, updated_at = now()
      where not ${createOnly}
      returning *
    ), schedule as (
      insert into prism_notifications.youtube_sources (source)
      select source from saved where platform = 'youtube' and enabled
      on conflict (source) do nothing
    ), feeds as (
      insert into prism_notifications.feed_sources (source)
      select source from saved where platform = 'rss' and enabled
      on conflict (source) do nothing
    )
    select ${sql.unsafe(ruleColumns)}, uploads from saved
  `
  const withoutUploads = () => sql<ExternalRule[]>`
    with saved as (
      insert into prism_notifications.external_rules (guild_id, platform, source, channel_id, enabled, template)
      values (${rule.guildId}, ${rule.platform}, ${rule.source}, ${rule.channelId},
        ${rule.enabled}, ${sql.json(rule.template)}::jsonb)
      on conflict (guild_id, platform, source) do update
        set channel_id = excluded.channel_id, enabled = excluded.enabled,
          template = excluded.template, updated_at = now()
      where not ${createOnly}
      returning *
    ), schedule as (
      insert into prism_notifications.youtube_sources (source)
      select source from saved where platform = 'youtube' and enabled
      on conflict (source) do nothing
    )
    select ${sql.unsafe(ruleColumns)}, false as uploads from saved
  `
  const [saved] = await withUploads().catch(error => {
    if (!missingColumn(error)) throw error
    // Turning uploads on needs the migration; saving everything else still works.
    if (rule.uploads) throw new UploadsUnavailableError()
    return withoutUploads()
  })
  return saved ?? null
}

// Sources whose upload alerts are on, so the poller only spends quota on them.
export async function hasUploadRules(config: NotificationBaseConfig, source: string) {
  const sql = notificationDatabase(config)
  const [row] = await sql<{ on: boolean }[]>`
    select exists (select 1 from prism_notifications.external_rules where platform = 'youtube' and source = ${source} and enabled and uploads) as on
  `.catch(error => { if (missingColumn(error)) return [{ on: false }]; throw error })
  return row?.on ?? false
}

export async function deleteExternalRule(config: NotificationBaseConfig, guildId: string, platform: ExternalPlatform, source: string) {
  const sql = notificationDatabase(config)
  await sql`
    with removed as (
      delete from prism_notifications.external_rules where guild_id = ${guildId} and platform = ${platform} and source = ${source}
      returning guild_id, platform, source
    )
    update prism_notifications.external_deliveries d set state = 'failed', updated_at = now()
    from removed where d.guild_id = removed.guild_id and d.platform = removed.platform and d.source = removed.source and d.state = 'pending'
  `
}

export async function enqueueExternalEvent(config: NotificationBaseConfig, event: ExternalLiveEvent) {
  const sql = notificationDatabase(config)
  await sql`
    insert into prism_notifications.external_deliveries
      (guild_id, platform, stream_id, source, channel_id, streamer, title${event.url ? sql`, url` : sql``})
    select guild_id, platform, ${event.streamId}, source, channel_id, ${event.streamer}, ${event.title}${event.url ? sql`, ${event.url}` : sql``}
    from prism_notifications.external_rules
    where platform = ${event.platform} and source = ${event.source} and enabled ${event.kind === 'upload' ? sql`and uploads` : sql``}
    on conflict do nothing
  `
}

export async function claimYoutubeSource(config: NotificationBaseConfig) {
  const sql = notificationDatabase(config)
  // Reserve quota and claim the channel in one statement. Pacific midnight is YouTube's quota boundary.
  const [row] = await sql<{ source: string }[]>`
    with due as (
      select s.source from prism_notifications.youtube_sources s
      where s.next_check_at <= now() and exists (
        select 1 from prism_notifications.external_rules r
        where r.source = s.source and r.platform = 'youtube' and r.enabled
      )
      order by s.next_check_at, s.source limit 1 for update of s skip locked
    ), quota as (
      insert into prism_notifications.youtube_daily_budget as budget (quota_day, searches)
      select (now() at time zone 'America/Los_Angeles')::date, 1 from due
      on conflict (quota_day) do update set searches = budget.searches + 1
      where budget.searches < 80
      returning quota_day
    )
    update prism_notifications.youtube_sources s set next_check_at = now() + interval '30 minutes'
    from due, quota where s.source = due.source returning s.source
  `
  return row?.source ?? null
}

type ExternalDelivery = Omit<ExternalLiveEvent, 'url'> & { guildId: string; channelId: string; attempts: number; template: NotificationTemplate | null; url: string | null }

export async function claimExternalDeliveries(config: NotificationBaseConfig, limit: number) {
  const sql = notificationDatabase(config)
  return sql<ExternalDelivery[]>`
    with batch as (
      select guild_id, platform, stream_id, source from prism_notifications.external_deliveries
      where state = 'pending' and available_at <= now() and expires_at > now()
      order by available_at, guild_id, platform, stream_id
      limit ${limit} for update skip locked
    ), claimed as (
      update prism_notifications.external_deliveries d
      set state = 'sending', attempts = d.attempts + 1, updated_at = now()
      from batch
      where (d.guild_id, d.platform, d.stream_id, d.source) = (batch.guild_id, batch.platform, batch.stream_id, batch.source)
      returning d.*
    )
    select d.guild_id as "guildId", d.platform, d.stream_id as "streamId", d.source, d.channel_id as "channelId",
      d.streamer, d.title, d.url, d.attempts, r.template
    from claimed d left join prism_notifications.external_rules r
      on r.guild_id = d.guild_id and r.platform = d.platform and r.enabled and r.source = d.source and r.channel_id = d.channel_id
  `
}

export async function finishExternalDelivery(config: NotificationBaseConfig, delivery: ExternalDelivery, result: TwitchDeliveryResult) {
  const sql = notificationDatabase(config)
  await sql`
    update prism_notifications.external_deliveries
    set state = ${result.state}, discord_message_id = ${result.state === 'sent' ? result.discordMessageId : null},
      available_at = now() + ${result.state === 'pending' ? result.retryAfter : 0}::double precision * interval '1 second',
      updated_at = now()
    where guild_id = ${delivery.guildId} and platform = ${delivery.platform} and stream_id = ${delivery.streamId}
      and source = ${delivery.source} and state = 'sending' and attempts = ${delivery.attempts}
  `
}

export async function retireExternalDeliveries(config: NotificationBaseConfig) {
  const sql = notificationDatabase(config)
  await sql`
    update prism_notifications.external_deliveries
    set state = case when state = 'sending' then 'uncertain' else 'failed' end, updated_at = now()
    where (state = 'sending' and updated_at < now() - interval '10 minutes')
      or (state = 'pending' and expires_at <= now())
  `
  await sql`
    delete from prism_notifications.external_deliveries
    where state in ('sent', 'failed', 'uncertain') and updated_at < now() - interval '14 days'
  `
  await sql`delete from prism_notifications.youtube_daily_budget where quota_day < current_date - 14`
}
