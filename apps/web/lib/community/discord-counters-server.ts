import 'server-only'
import { database } from '@/lib/dashboard/database'
import { reserveChannelRename } from '@/lib/dashboard/channel-cooldown'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { isRecord } from '@/lib/notifications/template'
import type { Runtime } from './runtime'
import { channelRenameLockKey, renameChannelTypes } from './channel-rename-access'
import { counterChannelName, discordCounterValue, type CounterMetric, type CounterSaveResult, type DiscordCounterRule, type DiscordCounterView } from './discord-counters'

const timeout = () => AbortSignal.timeout(4000)

export async function readDiscordCounters(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<DiscordCounterView[]>`
    select metric, channel_id as "channelId", prefix, enabled, last_count::float8 as "lastCount",
      checked_at::text as "checkedAt", issue
    from prism_community.discord_counters where guild_id = ${guildId} order by metric
  `.signal(timeout())
}

export async function saveDiscordCounter(config: DashboardConfig, guildId: string, guildName: string, rule: DiscordCounterRule): Promise<CounterSaveResult> {
  return database(config).begin(async sql => {
    // Shop Status uses this same lock so a channel cannot acquire two scheduled names.
    await sql`select pg_advisory_xact_lock(hashtextextended(${channelRenameLockKey(guildId)}::text, 0))`.signal(timeout())
    if (rule.enabled) {
      const [conflict] = await sql`
        select 1 from prism_community.shop_status where guild_id = ${guildId} and enabled and rule->>'channelId' = ${rule.channelId}
        union all
        select 1 from prism_community.discord_counters where guild_id = ${guildId}
          and enabled and channel_id = ${rule.channelId} and metric <> ${rule.metric}
        limit 1
      `.signal(timeout())
      if (conflict) return 'channel-in-use'
    }

    const [saved] = await sql`
      with guild as (
        insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
        on conflict (guild_id) do nothing
      )
      insert into prism_community.discord_counters as counter (guild_id, metric, channel_id, prefix, enabled)
      values (${guildId}, ${rule.metric}, ${rule.channelId}, ${rule.prefix}, ${rule.enabled})
      on conflict (guild_id, metric) do update
      set channel_id = excluded.channel_id, prefix = excluded.prefix, enabled = excluded.enabled,
          last_count = null, checked_at = null, issue = null, next_check = now(), lease_until = null
      where counter.lease_until is null or counter.lease_until <= now()
      returning guild_id
    `.signal(timeout())
    return saved ? 'saved' : 'busy'
  })
}

const discordCountPaths: Record<CounterMetric, (guildId: string) => string> = {
  members: guildId => `/guilds/${guildId}?with_counts=true`,
  roles: guildId => `/guilds/${guildId}/roles`,
  channels: guildId => `/guilds/${guildId}/channels`,
}

async function readJson(rt: Runtime, path: string) {
  const response = await rt.discord(path)
  if (!response.ok) { await response.body?.cancel().catch(() => {}); return null }
  return response.json() as Promise<unknown>
}

type DueCounter = Pick<DiscordCounterRule, 'metric' | 'channelId' | 'prefix'> & { guildId: string; lease: string }

async function updateCounterChannel(rt: Runtime, row: DueCounter, name: string, path: string) {
  if (!await reserveChannelRename(row.channelId)) return { issue: 'Waiting for the 10-minute channel rename cooldown.', retry: 600 }
  const response = await rt.discord(path, {
    method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-Audit-Log-Reason': 'Prism%20Discord%20counter' },
    body: JSON.stringify({ name }),
  })
  await response.body?.cancel().catch(() => {})
  if (response.status === 429) {
    const seconds = Number(response.headers.get('retry-after'))
    return { issue: 'Discord is rate-limiting channel renames.', retry: Number.isFinite(seconds) ? Math.max(600, Math.min(86400, Math.ceil(seconds))) : 600 }
  }
  // A refused rename (lost permission, channel gone) is retried hourly rather than every 10 minutes.
  return { issue: response.ok ? null : 'Discord rejected the rename. Check Prism’s channel permissions.', retry: response.ok ? 600 : 3600 }
}

async function processCounter(rt: Runtime, row: DueCounter) {
  const path = '/channels/' + row.channelId
  const [channel, data] = await Promise.all([readJson(rt, path), readJson(rt, discordCountPaths[row.metric](row.guildId))])
  if (!isRecord(channel) || channel.guild_id !== row.guildId || channel.id !== row.channelId
    || typeof channel.type !== 'number' || !renameChannelTypes.includes(channel.type)) {
    return { count: null, issue: 'The Discord channel is unavailable.', retry: 3600 }
  }
  const count = discordCounterValue(row.metric, row.guildId, data)
  if (count === null) return { count: null, issue: 'Discord did not provide this count.', retry: 600 }
  const name = counterChannelName(row.prefix, count)
  if (name === channel.name) return { count, issue: null, retry: 600 }
  const update = await updateCounterChannel(rt, row, name, path)
  return { count: update.issue ? null : count, ...update }
}

export async function syncDiscordCounters(rt: Runtime) {
  const sql = database(rt.config)
  const rows = await sql<DueCounter[]>`
    with due as (
      select guild_id, metric from prism_community.discord_counters where enabled and next_check <= now()
        and (lease_until is null or lease_until <= now())
      order by next_check, guild_id, metric limit 5 for update skip locked
    )
    update prism_community.discord_counters as counter set lease_until = now() + interval '45 seconds'
    from due where counter.guild_id = due.guild_id and counter.metric = due.metric
    returning counter.guild_id as "guildId", counter.metric, counter.channel_id as "channelId",
      counter.prefix, counter.lease_until::text as lease
  `.signal(timeout())

  const updated = await Promise.allSettled(rows.map(async row => {
    const { count, issue, retry } = await processCounter(rt, row).catch(() => ({
      count: null, issue: 'Could not verify the channel counter.', retry: 600,
    }))
    await sql`
      update prism_community.discord_counters set last_count = coalesce(${count}::bigint, last_count), issue = ${issue},
        checked_at = now(), next_check = now() + make_interval(secs => ${retry}::int), lease_until = null
      where guild_id = ${row.guildId} and metric = ${row.metric} and lease_until = ${row.lease}::timestamptz
    `.signal(timeout())
    return count !== null
  }))
  return updated.filter(result => result.status === 'fulfilled' && result.value).length
}
