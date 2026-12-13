import { isSnowflake } from '@/types/discord'

export const activityGroups = {
  all: { label: 'All activity', prefixes: [] },
  settings: { label: 'Settings & server changes', prefixes: ['dashboard', 'channel', 'role', 'decorator', 'server_setup', 'staff'] },
  alerts: { label: 'Alert tests', prefixes: ['notification'] },
  safety: { label: 'Moderation & safety', prefixes: ['moderation', 'raid', 'antinuke', 'honeypot', 'serverlog', 'automod'] },
  tickets: { label: 'Tickets', prefixes: ['ticket'] },
  community: { label: 'Community & automation', prefixes: ['community', 'giveaway', 'scheduled', 'levels', 'shards', 'rays', 'suggestion', 'profile', 'facet'] },
} as const
export type ActivityGroup = keyof typeof activityGroups
export type ActivityFilters = { group: ActivityGroup; days: 7 | 30 | 90; actorId: string | null; before: string | null; after?: string }
export type ActivityQuery = Record<string, string | string[] | undefined>

export function parseActivityFilters(query: ActivityQuery): ActivityFilters | null {
  const { group = 'all', days = '30', actor = '', before = '', after = '' } = query
  if (typeof group !== 'string' || !Object.hasOwn(activityGroups, group) || (days !== '7' && days !== '30' && days !== '90')
    || typeof actor !== 'string' || (actor && !isSnowflake(actor.trim()))
    || (before && after) || typeof after !== 'string' || (after && (!/^[1-9][0-9]{0,18}$/.test(after) || BigInt(after) > 9223372036854775807n))
    || typeof before !== 'string' || (before && (!/^[1-9][0-9]{0,18}$/.test(before) || BigInt(before) > 9223372036854775807n))) return null
  return { group: group as ActivityGroup, days: Number(days) as ActivityFilters['days'], actorId: actor.trim() || null, before: before || null, ...(after && { after }) }
}
