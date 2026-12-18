import 'server-only'
import { discordFetch, listGuildRoles, listVisibleGuildChannels } from '@/lib/notifications/discord'
import { isRecord } from '@/lib/notifications/template'
import { readShardReport } from '@/lib/status/shard-database'
import { shardForServer, type ShardReport } from '@/lib/status/shards'
import { isSnowflake } from '@/types/discord'

type Connection = 'connected' | 'access-required' | 'unconfigured' | 'unavailable'
type Gateway = { state: 'online' | 'offline' | 'stale' | 'unknown'; latencyMs: number | null }
type DiscordSnapshot = {
  connection: Connection
  members: number | null
  channels: number | null
  roles: number | null
  managedRoles: number | null
  online: number | null
  boosts: number | null
}

function empty(connection: Connection): DiscordSnapshot {
  return { connection, members: null, channels: null, roles: null, managedRoles: null, online: null, boosts: null }
}

function count(value: unknown) {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}

async function readDiscordSnapshot(guildId: string, viewerId: string): Promise<DiscordSnapshot> {
  const discordBotId = process.env.DISCORD_APPLICATION_ID
  const discordBotToken = process.env.DISCORD_BOT_TOKEN?.trim()
  if (!discordBotToken || !isSnowflake(discordBotId)) return empty('unconfigured')
  const config = { discordBotId, discordBotToken }

  try {
    const response = await discordFetch(config, `/guilds/${guildId}?with_counts=true`)
    if (!response.ok) {
      await response.body?.cancel().catch(() => {})
      return empty(response.status === 403 || response.status === 404 ? 'access-required' : 'unavailable')
    }
    const guild: unknown = await response.json()
    if (!isRecord(guild) || guild.id !== guildId) return empty('unavailable')

    const [channels, roles] = await Promise.all([
      listVisibleGuildChannels(config, guildId, viewerId).catch(() => null),
      listGuildRoles(config, guildId).catch(() => null),
    ])
    return {
      connection: 'connected',
      members: count(guild.approximate_member_count),
      online: count(guild.approximate_presence_count),
      boosts: count(guild.premium_subscription_count),
      channels: channels?.filter(channel => channel.type !== 4).length ?? null,
      roles: roles?.filter(role => role.id !== guildId).length ?? null,
      managedRoles: roles?.filter(role => role.id !== guildId && role.managed).length ?? null,
    }
  } catch {
    return empty('unavailable')
  }
}

function guildGateway(report: ShardReport, guildId: string): Gateway {
  if (report.mode === 'stale') return { state: 'stale', latencyMs: null }
  if (report.mode !== 'live') return { state: 'unknown', latencyMs: null }
  const shard = report.shards.find(item => item.id === shardForServer(guildId, report.shardCount))
  return shard ? { state: shard.connected ? 'online' : 'offline', latencyMs: shard.latencyMs }
    : { state: 'unknown', latencyMs: null }
}

export async function readLiveOverview(guildId: string, viewerId: string) {
  const [discord, report] = await Promise.all([readDiscordSnapshot(guildId, viewerId), readShardReport()])
  return { ...discord, gateway: guildGateway(report, guildId) }
}
