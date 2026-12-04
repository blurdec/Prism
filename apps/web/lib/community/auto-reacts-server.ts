import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { reactionReference } from './reaction-roles'
import { autoReactLimit, type AutoReactChange, type AutoReactRule } from './auto-reacts'
import type { Runtime } from './runtime'

const timeout = () => AbortSignal.timeout(3000)

export async function listAutoReacts(config: DashboardConfig, guildId: string) {
  return database(config)<AutoReactRule[]>`
    select channel_id as "channelId", reaction_key as key
    from prism_community.auto_reacts where guild_id = ${guildId}
    order by channel_id
  `.signal(timeout())
}

export async function saveAutoReact(config: DashboardConfig, guildId: string, guildName: string, change: AutoReactChange) {
  const sql = database(config)
  const { channelId, reaction } = change
  if (!reaction) {
    await sql`delete from prism_community.auto_reacts where guild_id = ${guildId} and channel_id = ${channelId}`.signal(timeout())
    return true
  }

  return sql.begin(async tx => {
    await tx`select pg_advisory_xact_lock(hashtextextended('prism:auto-reacts:' || ${guildId}, 0))`.signal(timeout())
    await tx`insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId})
      on conflict (guild_id) do nothing`.signal(timeout())
    const [saved] = await tx<{ saved: boolean }[]>`
      insert into prism_community.auto_reacts (guild_id, channel_id, reaction_key, reaction_api)
      select ${guildId}, ${channelId}, ${reaction.key}, ${reaction.api}
      where exists (select 1 from prism_community.auto_reacts where guild_id = ${guildId} and channel_id = ${channelId})
        or (select count(*) from prism_community.auto_reacts where guild_id = ${guildId}) < ${autoReactLimit}
      on conflict (guild_id, channel_id) do update set reaction_key = excluded.reaction_key, reaction_api = excluded.reaction_api
      returning true as saved
    `.signal(timeout())
    return !!saved
  })
}

export async function applyAutoReact(rt: Runtime, guildId: string, channelId: string, messageId: string) {
  const sql = database(rt.config)
  // One new message per five seconds per channel, even if several relay requests overlap.
  const [rule] = await sql<{ api: string }[]>`
    update prism_community.auto_reacts
    set next_at = now() + interval '5 seconds', last_message_id = ${messageId}::numeric
    where guild_id = ${guildId} and channel_id = ${channelId} and next_at <= now()
      and (last_message_id is null or last_message_id < ${messageId}::numeric)
    returning reaction_api as api
  `.signal(timeout())
  const reaction = rule && reactionReference(rule.api)
  if (!reaction) return

  const response = await rt.discord(`/channels/${channelId}/messages/${messageId}/reactions/${encodeURIComponent(reaction.api)}/@me`, { method: 'PUT' })
  const retryAfter = response.headers.get('retry-after')
  await response.body?.cancel().catch(() => {})
  if (response.ok) return

  // Back off on unavailable reactions and permission changes; Discord's PUT is idempotent.
  const pause = response.status === 429 ? Math.min(3600, Math.max(5, Math.ceil(Number(retryAfter) || 30)))
    : response.status === 400 || response.status === 403 || response.status === 404 ? 120 : 30
  await sql`
    update prism_community.auto_reacts set next_at = greatest(next_at, now() + make_interval(secs => ${pause}))
    where guild_id = ${guildId} and channel_id = ${channelId} and last_message_id = ${messageId}::numeric
  `.signal(timeout())
}
