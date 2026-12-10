import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { mirroredKeys, readCommunity, type CommunityChange, type CommunitySettings } from './settings'
import type { GiveawayView } from './posts'
import type { TicketStatus, Transcript } from './tickets'

const timeout = (ms = 3_000) => AbortSignal.timeout(ms)

export async function readCommunitySettings(config: DashboardConfig, guildId: string): Promise<CommunitySettings | null> {
  const sql = database(config)
  const [row] = await sql<{ settings_json: unknown }[]>`
    select settings_json from prism.guilds where guild_id = ${guildId}
  `.signal(timeout(2_500))
  return row ? readCommunity(row.settings_json) : null
}

export async function saveCommunityModule(config: DashboardConfig, guildId: string, guildName: string, actorId: string, change: CommunityChange) {
  const sql = database(config)
  const patch = { [change.module]: change.settings, ...mirroredKeys(change) }
  await sql`
    with saved as (
      insert into prism.guilds (guild_id, name, settings_json)
      values (${guildId}, ${guildName.slice(0, 100) || guildId}, ${sql.json(patch as never)}::jsonb)
      on conflict (guild_id) do update set settings_json = prism.guilds.settings_json || excluded.settings_json
      returning guild_id
    )
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    select guild_id, ${actorId}, 'dashboard.settings_updated', ${sql.json({ keys: Object.keys(patch) })}::jsonb from saved
  `.signal(timeout())
}

// Records the panel message so the next publish edits it instead of posting a second panel.
export async function savePanelMessage(config: DashboardConfig, guildId: string, channelId: string, messageId: string) {
  const sql = database(config)
  await sql`
    update prism.guilds set settings_json = jsonb_set(jsonb_set(settings_json, '{tickets,panelChannelId}', to_jsonb(${channelId}::text), true),
      '{tickets,panelMessageId}', to_jsonb(${messageId}::text), true)
    where guild_id = ${guildId} and settings_json ? 'tickets'
  `.signal(timeout())
}

export async function audit(config: DashboardConfig, guildId: string, guildName: string, actorId: string | null, eventType: string, details: Record<string, unknown>) {
  const sql = database(config)
  await sql`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    )
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    values (${guildId}, ${actorId}, ${eventType}, ${sql.json(details as never)}::jsonb)
  `.signal(timeout(2_500))
}

// Reserves a request id before posting. Returns null when the same request was already made, so a retried
// create does not post twice. The partial unique index on audit_logs is the guard.
export async function claimRequest(config: DashboardConfig, guildId: string, guildName: string, actorId: string,
  eventType: 'community.poll' | 'community.event', requestId: string) {
  const sql = database(config)
  const rows = await sql<{ id: string }[]>`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    )
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    values (${guildId}, ${actorId}, ${eventType}, ${sql.json({ requestId, state: 'pending' })}::jsonb)
    on conflict (guild_id, event_type, (details->>'requestId')) where event_type in ('community.poll', 'community.event') do nothing
    returning id::text
  `.signal(timeout())
  return rows[0]?.id ?? null
}

export async function finishRequest(config: DashboardConfig, auditId: string, details: Record<string, unknown> | null) {
  const sql = database(config)
  if (details === null) await sql`delete from prism.audit_logs where id = ${auditId}::bigint`.signal(timeout())
  else await sql`update prism.audit_logs set details = details || ${sql.json(details as never)}::jsonb where id = ${auditId}::bigint`.signal(timeout())
}

// ---------- Tickets ----------

export type TicketRow = {
  id: string; ownerId: string; channelId: string | null; status: TicketStatus; claimedBy: string | null
  closedBy: string | null; createdAt: string; closedAt: string | null; transcript: boolean
}

const ticketColumns = (sql: ReturnType<typeof database>) => sql`
  t.id::text, t.owner_id as "ownerId", t.channel_id as "channelId", t.status, t.claimed_by as "claimedBy", t.closed_by as "closedBy",
  t.created_at as "createdAt", t.closed_at as "closedAt",
  exists (select 1 from prism_community.ticket_transcripts tr where tr.ticket_id = t.id and tr.expires_at > now()) as transcript`

// Reserves the member's single open ticket. Returns null when one is already open.
export async function reserveTicket(config: DashboardConfig, guildId: string, guildName: string, ownerId: string) {
  const sql = database(config)
  const rows = await sql<{ id: string }[]>`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    )
    insert into prism.tickets (guild_id, owner_id, status) values (${guildId}, ${ownerId}, 'open')
    on conflict (guild_id, owner_id) where status <> 'closed' do nothing
    returning id::text
  `.signal(timeout())
  return rows[0]?.id ?? null
}

export async function openTicketFor(config: DashboardConfig, guildId: string, ownerId: string) {
  const sql = database(config)
  const [row] = await sql<TicketRow[]>`
    select ${ticketColumns(sql)} from prism.tickets t where t.guild_id = ${guildId} and t.owner_id = ${ownerId} and t.status <> 'closed'
  `.signal(timeout())
  return row ?? null
}

export async function attachTicketChannel(config: DashboardConfig, ticketId: string, channelId: string) {
  const sql = database(config)
  await sql`update prism.tickets set channel_id = ${channelId} where id = ${ticketId}::bigint`.signal(timeout())
}

export async function discardTicket(config: DashboardConfig, ticketId: string) {
  const sql = database(config)
  await sql`delete from prism.tickets where id = ${ticketId}::bigint and channel_id is null`.signal(timeout())
}

export async function readTicket(config: DashboardConfig, guildId: string, ticketId: string) {
  const sql = database(config)
  const [row] = await sql<TicketRow[]>`
    select ${ticketColumns(sql)} from prism.tickets t where t.guild_id = ${guildId} and t.id = ${ticketId}::bigint
  `.signal(timeout())
  return row ?? null
}

// The ticket a channel belongs to, newest first, for slash commands used inside it.
export async function ticketForChannel(config: DashboardConfig, guildId: string, channelId: string) {
  const sql = database(config)
  const [row] = await sql<TicketRow[]>`
    select ${ticketColumns(sql)} from prism.tickets t where t.guild_id = ${guildId} and t.channel_id = ${channelId}
    order by t.id desc limit 1
  `.signal(timeout())
  return row ?? null
}

// Atomic transitions: only the first claim or close succeeds; repeats return null.
export async function claimTicket(config: DashboardConfig, guildId: string, ticketId: string, staffId: string) {
  const sql = database(config)
  const [row] = await sql<{ id: string }[]>`
    update prism.tickets set status = 'claimed', claimed_by = ${staffId}
    where guild_id = ${guildId} and id = ${ticketId}::bigint and status = 'open' returning id::text
  `.signal(timeout())
  return !!row
}

export async function closeTicket(config: DashboardConfig, guildId: string, ticketId: string, closedBy: string) {
  const sql = database(config)
  const [row] = await sql<TicketRow[]>`
    update prism.tickets t set status = 'closed', closed_by = ${closedBy}, closed_at = now()
    where t.guild_id = ${guildId} and t.id = ${ticketId}::bigint and t.status <> 'closed'
    returning ${ticketColumns(sql)}
  `.signal(timeout())
  return row ?? null
}

// Reopens a closed ticket unless its owner already has another one open (the one-open-ticket index decides).
export async function reopenTicket(config: DashboardConfig, guildId: string, ticketId: string) {
  const sql = database(config)
  const rows = await sql<TicketRow[]>`
    update prism.tickets t set status = 'open', claimed_by = null, closed_by = null, closed_at = null
    where t.guild_id = ${guildId} and t.id = ${ticketId}::bigint and t.status = 'closed'
      and not exists (select 1 from prism.tickets o where o.guild_id = t.guild_id and o.owner_id = t.owner_id and o.status <> 'closed')
    returning ${ticketColumns(sql)}
  `.signal(timeout())
  return rows[0] ?? null
}

// Stores the first rating only. Returns false when the ticket is not closed, not the member's, or already rated.
export async function rateTicket(config: DashboardConfig, guildId: string, ticketId: string, ownerId: string, score: number) {
  const sql = database(config)
  const rows = await sql<{ id: string }[]>`
    insert into prism.audit_logs (guild_id, actor_id, event_type, details)
    select ${guildId}, ${ownerId}, 'ticket.rated', jsonb_build_object('ticketId', ${ticketId}::text, 'rating', ${score}::int)
    where exists (select 1 from prism.tickets where guild_id = ${guildId} and id = ${ticketId}::bigint and owner_id = ${ownerId} and status = 'closed')
      and not exists (select 1 from prism.audit_logs where guild_id = ${guildId} and event_type = 'ticket.rated' and details->>'ticketId' = ${ticketId})
    returning id::text
  `.signal(timeout())
  return rows.length > 0
}

export async function saveTranscript(config: DashboardConfig, guildId: string, transcript: Transcript, days: number) {
  const sql = database(config)
  await sql`
    with expired as (
      delete from prism_community.ticket_transcripts where guild_id = ${guildId} and expires_at < now()
    )
    insert into prism_community.ticket_transcripts (ticket_id, guild_id, body, message_count, expires_at)
    values (${transcript.ticketId}::bigint, ${guildId}, ${sql.json(transcript as never)}::jsonb, ${transcript.messages.length},
      now() + make_interval(days => ${days}::int))
    -- A reopened ticket is closed again with its full history, so the newer transcript replaces the older one.
    on conflict (ticket_id) do update set body = excluded.body, message_count = excluded.message_count, expires_at = excluded.expires_at
  `.signal(timeout(5_000))
}

export async function readTranscript(config: DashboardConfig, guildId: string, ticketId: string) {
  const sql = database(config)
  const [row] = await sql<{ body: unknown }[]>`
    select tr.body from prism_community.ticket_transcripts tr
    join prism.tickets t on t.id = tr.ticket_id and t.guild_id = tr.guild_id
    where tr.guild_id = ${guildId} and tr.ticket_id = ${ticketId}::bigint and tr.expires_at > now()
      and t.status = 'closed'
  `.signal(timeout())
  return row?.body ?? null
}

export async function listTickets(config: DashboardConfig, guildId: string, status: 'active' | 'closed', page: number, pageSize = 20) {
  const sql = database(config)
  const filter = () => status === 'active' ? sql`t.status <> 'closed'` : sql`t.status = 'closed'`
  const [rows, [total]] = await Promise.all([
    sql<TicketRow[]>`
      select ${ticketColumns(sql)} from prism.tickets t where t.guild_id = ${guildId} and t.owner_id is not null and ${filter()}
      order by t.created_at desc, t.id desc limit ${pageSize} offset ${(page - 1) * pageSize}
    `.signal(timeout()),
    sql<{ count: number }[]>`select count(*)::int as count from prism.tickets t where t.guild_id = ${guildId} and t.owner_id is not null and ${filter()}`.signal(timeout()),
  ])
  return { tickets: rows, total: total?.count ?? 0 }
}

// ---------- Giveaways ----------

const giveawayColumns = (sql: ReturnType<typeof database>) => sql`
  g.id::text, g.prize, g.winners, g.ends_at as "endsAt", g.required_role_id as "requiredRoleId", g.status,
  g.winner_ids as "winnerIds", g.channel_id as "channelId", g.message_id as "messageId", g.rounds,
  (select count(*)::int from prism_community.giveaway_entries e where e.giveaway_id = g.id) as entries`

export type GiveawayRow = GiveawayView & { channelId: string; messageId: string | null; rounds: number; guildId?: string }

export async function createGiveaway(config: DashboardConfig, guildId: string, guildName: string, actorId: string,
  input: { requestId: string; channelId: string; prize: string; winners: number; minutes: number; requiredRoleId: string | null }) {
  const sql = database(config)
  const rows = await sql<GiveawayRow[]>`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    ), created as (
      insert into prism_community.giveaways (guild_id, request_key, channel_id, prize, winners, required_role_id, ends_at, created_by)
      values (${guildId}, ${input.requestId}, ${input.channelId}, ${input.prize}, ${input.winners}, ${input.requiredRoleId},
        now() + make_interval(mins => ${input.minutes}::int), ${actorId})
      on conflict (guild_id, request_key) do nothing
      returning *
    )
    select ${giveawayColumns(sql)} from created g
  `.signal(timeout())
  return rows[0] ?? null
}

export async function setGiveawayMessage(config: DashboardConfig, giveawayId: string, messageId: string | null) {
  const sql = database(config)
  if (messageId) await sql`update prism_community.giveaways set message_id = ${messageId} where id = ${giveawayId}::bigint`.signal(timeout())
  else await sql`delete from prism_community.giveaways where id = ${giveawayId}::bigint and message_id is null and status = 'running'`.signal(timeout())
}

export async function readGiveaway(config: DashboardConfig, guildId: string, giveawayId: string) {
  const sql = database(config)
  const [row] = await sql<GiveawayRow[]>`
    select ${giveawayColumns(sql)} from prism_community.giveaways g where g.guild_id = ${guildId} and g.id = ${giveawayId}::bigint
  `.signal(timeout())
  return row ?? null
}

export async function listGiveaways(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  return sql<GiveawayRow[]>`
    select ${giveawayColumns(sql)} from prism_community.giveaways g where g.guild_id = ${guildId}
    order by g.created_at desc limit 20
  `.signal(timeout())
}

export async function enterGiveaway(config: DashboardConfig, guildId: string, giveawayId: string, userId: string) {
  const sql = database(config)
  const [row] = await sql<{ status: string; ended: boolean; requiredRoleId: string | null; inserted: boolean }[]>`
    with target as (
      select id, status, ends_at <= now() as ended, required_role_id from prism_community.giveaways
      where guild_id = ${guildId} and id = ${giveawayId}::bigint
    ), added as (
      insert into prism_community.giveaway_entries (giveaway_id, user_id)
      select id, ${userId} from target where status = 'running' and not ended
      on conflict do nothing returning 1
    )
    select status, ended, required_role_id as "requiredRoleId", exists (select 1 from added) as inserted from target
  `.signal(timeout())
  return row ?? null
}

// Draws winners once with a strong random order. Repeated calls on an ended giveaway return null.
// reroll draws again from entries that have not won yet.
export async function drawGiveaway(config: DashboardConfig, guildId: string | null, giveawayId: string, mode: 'end' | 'reroll') {
  const sql = database(config)
  const [row] = await sql<(GiveawayRow & { guildId: string })[]>`
    with target as (
      select * from prism_community.giveaways
      where id = ${giveawayId}::bigint and (${guildId}::text is null or guild_id = ${guildId})
        and status = ${mode === 'end' ? 'running' : 'ended'}
      for update
    ), picked as (
      select coalesce(array_agg(user_id), '{}') as ids from (
        select e.user_id from prism_community.giveaway_entries e, target
        where e.giveaway_id = target.id and (${mode} = 'end' or not e.user_id = any(target.winner_ids))
        order by gen_random_uuid() limit (select winners from target)
      ) chosen
    ), updated as (
      update prism_community.giveaways g set status = 'ended', winner_ids = picked.ids, rounds = g.rounds + 1,
        ends_at = case when ${mode} = 'end' then least(g.ends_at, now()) else g.ends_at end
      from target, picked where g.id = target.id and (${mode} = 'end' or cardinality(picked.ids) > 0)
      returning g.*
    )
    select ${giveawayColumns(sql)}, g.guild_id as "guildId" from updated g
  `.signal(timeout())
  return row ?? null
}

export async function cancelGiveaway(config: DashboardConfig, guildId: string, giveawayId: string) {
  const sql = database(config)
  const [row] = await sql<GiveawayRow[]>`
    with updated as (
      update prism_community.giveaways set status = 'cancelled'
      where guild_id = ${guildId} and id = ${giveawayId}::bigint and status = 'running' returning *
    )
    select ${giveawayColumns(sql)} from updated g
  `.signal(timeout())
  return row ?? null
}

export async function dueGiveaways(config: DashboardConfig, limit = 10) {
  const sql = database(config)
  const rows = await sql<{ id: string }[]>`
    select id::text from prism_community.giveaways where status = 'running' and ends_at <= now() order by ends_at limit ${limit}
  `.signal(timeout())
  return rows.map(row => row.id)
}

// ---------- Light (levels) ----------

// Adds XP only when the member's cooldown has passed. Returns null when the message earned nothing.
export async function awardXp(config: DashboardConfig, guildId: string, guildName: string, userId: string, gain: number, cooldownSeconds: number) {
  const sql = database(config)
  const [row] = await sql<{ xp: string; level: number }[]>`
    with guild as (
      insert into prism.guilds (guild_id, name) values (${guildId}, ${guildName.slice(0, 100) || guildId}) on conflict (guild_id) do nothing
    )
    insert into prism.member_levels as m (guild_id, user_id, xp, level, last_message_xp_at)
    values (${guildId}, ${userId}, ${gain}, 0, now())
    on conflict (guild_id, user_id) do update set xp = m.xp + excluded.xp, last_message_xp_at = now()
    where m.last_message_xp_at is null or m.last_message_xp_at <= now() - make_interval(secs => ${cooldownSeconds}::int)
    returning xp::text, level
  `.signal(timeout())
  return row ? { xp: Number(row.xp), level: row.level } : null
}

// Raises the stored level; returns true only for the request that moved it.
export async function awardVoiceXp(config: DashboardConfig, guildId: string, users: string[], minute: number, gain: number) {
  if (users.length === 0) return []
  const sql = database(config)
  const rows = await sql<{ userId: string; xp: string; level: number }[]>`
    insert into prism.member_levels as m (guild_id, user_id, xp, level, voice_xp, last_voice_xp_minute, voice_minutes)
    select g.guild_id, attendees.user_id, ${gain}, 0, ${gain}, ${minute}, 1
    from prism.guilds g
    cross join jsonb_array_elements_text(${sql.json(users)}::jsonb) as attendees(user_id)
    where g.guild_id = ${guildId}
      and g.settings_json #>> '{levels,voiceEnabled}' = 'true'
      and g.settings_json #>> '{levels,voiceXpPerMinute}' = ${String(gain)}
    order by attendees.user_id
    on conflict (guild_id, user_id) do update set
      xp = m.xp + excluded.xp, voice_xp = m.voice_xp + excluded.voice_xp, voice_minutes = m.voice_minutes + 1,
      last_voice_xp_minute = excluded.last_voice_xp_minute
    where m.last_voice_xp_minute is null or m.last_voice_xp_minute < excluded.last_voice_xp_minute
    returning user_id as "userId", xp::text, level
  `.signal(timeout())
  return rows.map(row => ({ ...row, xp: Number(row.xp) }))
}

export async function raiseLevel(config: DashboardConfig, guildId: string, userId: string, level: number) {
  const sql = database(config)
  const [row] = await sql<{ level: number }[]>`
    update prism.member_levels set level = ${level} where guild_id = ${guildId} and user_id = ${userId} and level < ${level} returning level
  `.signal(timeout())
  return !!row
}

export async function readRank(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const [row] = await sql<{ xp: string; level: number; rank: number; members: number }[]>`
    with ranked as (
      select user_id, xp, level, rank() over (order by xp desc)::int as rank from prism.member_levels where guild_id = ${guildId} and xp > 0
    )
    select xp::text, level, rank, (select count(*)::int from ranked) as members from ranked where user_id = ${userId}
  `.signal(timeout())
  return row ? { xp: Number(row.xp), level: row.level, rank: row.rank, members: row.members } : null
}

// /levels in Discord: the top 10 members of this server, shown only inside the server as mentions that do not ping.
export async function readLevelTop(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const rows = await sql<{ userId: string; level: number; xp: string }[]>`
    select user_id as "userId", level, xp::text from prism.member_levels
    where guild_id = ${guildId} and xp > 0 order by xp desc, user_id limit 10
  `.signal(timeout())
  return rows.map(row => ({ userId: row.userId, level: row.level, xp: Number(row.xp) }))
}

// Leaderboard without identities: rank, level and XP only, matching the public leaderboard's rules.
export async function readLevelBoard(config: DashboardConfig, guildId: string) {
  const sql = database(config)
  const [rows, [summary]] = await Promise.all([
    sql<{ rank: number; level: number; xp: string }[]>`
      select (row_number() over (order by xp desc, user_id))::int as rank, level, xp::text
      from prism.member_levels where guild_id = ${guildId} and xp > 0 order by xp desc, user_id limit 10
    `.signal(timeout()),
    sql<{ members: number; xp: string; active: number; voiceXp: string }[]>`
      select count(*)::int as members, coalesce(sum(xp), 0)::text as xp,
        count(*) filter (where last_message_xp_at > now() - interval '7 days'
          or last_voice_xp_minute > extract(epoch from now() - interval '7 days') / 60)::int as active,
        coalesce(sum(voice_xp), 0)::text as "voiceXp"
      from prism.member_levels where guild_id = ${guildId} and xp > 0
    `.signal(timeout()),
  ])
  return { top: rows, members: summary?.members ?? 0, totalXp: summary?.xp ?? '0', activeThisWeek: summary?.active ?? 0, voiceXp: summary?.voiceXp ?? '0' }
}
