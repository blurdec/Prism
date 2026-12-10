import 'server-only'
import { createHash, createHmac } from 'node:crypto'
import type { DashboardConfig } from './config'
import { database } from './database'
import { matchInviteJoin, parseInviteSnapshot, type InviteSnapshot, type InviteTrackingReport } from './invite-tracking'
import { discordFetch, type DiscordBotConfig } from '@/lib/notifications/discord'

const timeout = () => AbortSignal.timeout(3_000)
const jsonSnapshot = (sql: ReturnType<typeof database>, snapshot: InviteSnapshot | null) => snapshot === null ? null : sql.json(snapshot)

export async function readDiscordInviteSnapshot(config: DashboardConfig, bot: DiscordBotConfig, guildId: string) {
  const response = await discordFetch(bot, '/guilds/' + guildId + '/invites')
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    return { snapshot: null, status: response.status }
  }
  const entries: unknown = await response.json().catch(() => null)
  const snapshot = parseInviteSnapshot(entries, code => createHmac('sha256', config.sessionSecret).update(guildId + ':' + code).digest('hex'))
  return { snapshot, status: snapshot === null ? 502 : 200 }
}

export async function setInviteTracking(config: DashboardConfig, guildId: string, enabled: boolean, snapshot: InviteSnapshot | null) {
  const sql = database(config)
  await sql`
    insert into prism_community.invite_tracking (guild_id, enabled, snapshot)
    values (${guildId}, ${enabled}, ${jsonSnapshot(sql, snapshot)})
    on conflict (guild_id) do update
    set enabled = excluded.enabled, snapshot = excluded.snapshot,
      generation = invite_tracking.generation + 1, lease_key = null, leased_until = null
    where invite_tracking.enabled is distinct from excluded.enabled
  `.signal(timeout())
}

export async function readInviteTracking(config: DashboardConfig, guildId: string, inviterId: string | null = null): Promise<InviteTrackingReport & { personal: number }> {
  const sql = database(config)
  const [report] = await sql<(Omit<InviteTrackingReport, 'workerConfigured'> & { personal: number })[]>`
    with recent as (
      select member_id, inviter_id, event_key, joined_at
      from prism_community.invite_joins
      where guild_id = ${guildId} and joined_at >= now() - interval '30 days'
    ), top as (
      select inviter_id as id, count(*)::int as joins
      from recent where inviter_id is not null group by 1 order by joins desc, id limit 20
    )
    select coalesce((select enabled from prism_community.invite_tracking where guild_id = ${guildId}), false) as enabled,
      (select count(*)::int from recent where inviter_id is not null) as matched,
      (select count(*)::int from recent where inviter_id is null) as unknown,
      (select count(*)::int from recent where inviter_id = ${inviterId}) as personal,
      coalesce((select jsonb_agg(top order by joins desc, id) from top), '[]'::jsonb) as inviters,
      coalesce((select jsonb_agg(jsonb_build_object('memberId', member_id, 'inviterId', inviter_id, 'joinedAt', joined_at)
        order by joined_at desc, event_key) from (
          select * from recent order by joined_at desc, event_key limit 50
        ) as latest), '[]'::jsonb) as joins
  `.signal(timeout())
  return { enabled: false, matched: 0, unknown: 0, personal: 0, inviters: [], joins: [], ...report,
    workerConfigured: (process.env.PRISM_MEMBER_EVENTS_TOKEN?.trim().length ?? 0) >= 32 }
}

export async function inviteTrackingEnabled(config: DashboardConfig, guildId: string) {
  const [row] = await database(config)<{ enabled: boolean }[]>`
    select enabled from prism_community.invite_tracking where guild_id = ${guildId}
  `.signal(timeout())
  return row?.enabled ?? false
}

export async function pruneInviteTracking(config: DashboardConfig) {
  const sql = database(config)
  await sql`
    delete from prism_community.invite_joins where (guild_id, event_key) in (
      select guild_id, event_key from prism_community.invite_joins
      where joined_at < now() - interval '30 days' order by joined_at limit 1000
    )
  `.signal(timeout())
}

/** Records a join and, when the invite can be matched, returns who invited them and how many joins they have now. */
export async function recordInviteJoin(config: DashboardConfig, bot: DiscordBotConfig, guildId: string, event: { id: string; memberId: string }): Promise<{ inviterId: string; invites: number } | null> {
  const sql = database(config)
  const eventKey = createHash('sha256').update(event.id).digest('hex')
  const [claim] = await sql<{ generation: string; claimed: boolean; previous: InviteSnapshot | null }[]>`
    with state as materialized (
      select guild_id, snapshot, leased_until, lease_key from prism_community.invite_tracking
      where guild_id = ${guildId} and enabled for update
    ), added as (
      insert into prism_community.invite_joins (guild_id, event_key, member_id)
      select guild_id, ${eventKey}, ${event.memberId} from state
      on conflict (guild_id, event_key) do nothing
      returning guild_id
    )
    update prism_community.invite_tracking as tracking
    set generation = generation + 1,
      lease_key = case when state.leased_until > now() then state.lease_key else ${eventKey} end,
      leased_until = case when state.leased_until > now() then state.leased_until else now() + interval '10 seconds' end
    from state, added
    where tracking.guild_id = state.guild_id and tracking.guild_id = added.guild_id
    returning tracking.generation::text, (tracking.lease_key = ${eventKey}) as claimed,
      case when state.lease_key is null then state.snapshot else null end as previous
  `.signal(timeout())
  if (!claim?.claimed) return null

  const { snapshot } = await readDiscordInviteSnapshot(config, bot, guildId).catch(() => ({ snapshot: null }))
  const inviterId = matchInviteJoin(claim.previous, snapshot)
  // If a second member joined during the fetch, both joins remain unknown and the baseline is re-seeded.
  const [matched] = await sql<{ invites: number }[]>`
    with completed as (
      update prism_community.invite_tracking
      set snapshot = case when generation = ${claim.generation}::bigint then ${jsonSnapshot(sql, snapshot)}::jsonb else null end,
        lease_key = null, leased_until = null
      where guild_id = ${guildId} and enabled and lease_key = ${eventKey}
      returning generation
    )
    , joined as (
      update prism_community.invite_joins set inviter_id = ${inviterId}
      from completed where guild_id = ${guildId} and event_key = ${eventKey}
        and completed.generation = ${claim.generation}::bigint
      returning inviter_id
    )
    select (select count(*)::int from prism_community.invite_joins where guild_id = ${guildId} and inviter_id = joined.inviter_id) + 1 as invites
    from joined where joined.inviter_id is not null
  `.signal(timeout())
  return inviterId && matched ? { inviterId, invites: matched.invites } : null
}
