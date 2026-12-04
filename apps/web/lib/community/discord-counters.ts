import { isRecord } from '@/lib/notifications/template'
import { isSnowflake } from '@/types/discord'

export const counterMetrics = ['members', 'channels', 'roles'] as const
export type CounterMetric = typeof counterMetrics[number]

export const counterMetricLabels: Record<CounterMetric, string> = {
  members: 'Members (approximate)',
  channels: 'Channels',
  roles: 'Roles',
}

export type DiscordCounterRule = { metric: CounterMetric; channelId: string; prefix: string; enabled: boolean }
export type DiscordCounterView = DiscordCounterRule & {
  lastCount: number | null; issue: string | null; checkedAt: string | null
}

export type CounterSaveResult = 'saved' | 'channel-in-use' | 'busy'

export function parseDiscordCounter(value: unknown): DiscordCounterRule | null {
  if (!isRecord(value) || Object.keys(value).length !== 4) return null
  const { metric, channelId, prefix, enabled } = value
  if (metric !== 'members' && metric !== 'channels' && metric !== 'roles') return null
  if (!isSnowflake(channelId) || channelId.length < 17 || typeof enabled !== 'boolean') return null
  if (typeof prefix !== 'string' || !/^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/.test(prefix)) return null
  return { metric, channelId, prefix, enabled }
}

export const counterChannelName = (prefix: string, count: number) => `${prefix}-${count}`

export function discordCounterValue(metric: CounterMetric, guildId: string, data: unknown): number | null {
  if (metric === 'members') {
    if (!isRecord(data) || data.id !== guildId) return null
    const count = data.approximate_member_count
    return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : null
  }

  if (!Array.isArray(data)) return null
  const ids = new Set<string>()
  for (const item of data) {
    if (!isRecord(item) || !isSnowflake(item.id) || (item.guild_id !== undefined && item.guild_id !== guildId)) return null
    if (metric === 'channels' && typeof item.type !== 'number') return null
    if (metric === 'roles' ? item.id !== guildId : item.type !== 4) ids.add(item.id)
  }
  return ids.size
}
