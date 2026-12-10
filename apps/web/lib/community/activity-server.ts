import 'server-only'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { emptyTotals, type GoalMetric, type SpectrumKind, type SpectrumTotals } from './activity'

const timeout = () => AbortSignal.timeout(4000)
export type ActivityKind = 'message' | 'voice' | 'music' | 'focus'
export const gameTypes = ['coinflip', 'dice', 'slots', 'blackjack']

/**
 * Adds to today's counter (Bangkok day) for each member. Called after a message earned XP, a voice minute was
 * credited, or a song request was queued. Failures are only logged by callers: counting never blocks the feature.
 */
export async function bumpActivity(config: DashboardConfig, guildId: string, kind: ActivityKind, userIds: string[], amount = 1) {
  if (!userIds.length || amount <= 0) return
  const sql = database(config)
  await sql`
    insert into prism_community.activity_daily as a (guild_id, user_id, day, kind, amount)
    select g.guild_id, member.user_id, (now() at time zone 'Asia/Bangkok')::date, ${kind}, ${Math.round(amount)}
    from prism.guilds g cross join jsonb_array_elements_text(${sql.json(userIds)}::jsonb) as member(user_id)
    where g.guild_id = ${guildId}
    on conflict (guild_id, user_id, day, kind) do update set amount = a.amount + excluded.amount
  `.signal(timeout())
}

const kindOf: Record<ActivityKind, SpectrumKind> = { message: 'chat', voice: 'voice', music: 'music', focus: 'focus' }

/** One member's last 30 days, for /spectrum. */
export async function readSpectrumTotals(config: DashboardConfig, guildId: string, userId: string): Promise<SpectrumTotals> {
  const sql = database(config)
  const [counters, transactions] = await Promise.all([
    sql<{ kind: ActivityKind; amount: string }[]>`
      select kind, sum(amount)::text as amount from prism_community.activity_daily
      where guild_id = ${guildId} and user_id = ${userId} and day > (now() at time zone 'Asia/Bangkok')::date - 30
      group by kind
    `.signal(timeout()),
    sql<{ games: string; cards: string }[]>`
      select count(*) filter (where type = any(${gameTypes}))::text as games,
        count(*) filter (where type = 'card_draw')::text as cards
      from prism.transactions where guild_id = ${guildId} and user_id = ${userId} and created_at > now() - interval '30 days'
    `.signal(timeout()),
  ])
  const totals = emptyTotals()
  for (const row of counters) totals[kindOf[row.kind]] = Number(row.amount)
  totals.game = Number(transactions[0]?.games ?? 0)
  totals.card = Number(transactions[0]?.cards ?? 0)
  return totals
}

/** Everyone active in the last 30 days, with their totals (for the daily colour roles). At most `limit` members. */
export async function readGuildSpectrum(config: DashboardConfig, guildId: string, limit = 500) {
  const sql = database(config)
  const rows = await sql<{ userId: string; kind: string; amount: string }[]>`
    with members as (
      select user_id from prism_community.activity_daily
      where guild_id = ${guildId} and day > (now() at time zone 'Asia/Bangkok')::date - 30
      group by user_id order by sum(amount) desc limit ${limit}
    )
    select a.user_id as "userId", a.kind, sum(a.amount)::text as amount from prism_community.activity_daily a
    join members m using (user_id)
    where a.guild_id = ${guildId} and a.day > (now() at time zone 'Asia/Bangkok')::date - 30
    group by a.user_id, a.kind
    union all
    select t.user_id, case when t.type = 'card_draw' then 'card' else 'game' end, count(*)::text from prism.transactions t
    join members m using (user_id)
    where t.guild_id = ${guildId} and t.created_at > now() - interval '30 days' and (t.type = 'card_draw' or t.type = any(${gameTypes}))
    group by t.user_id, 2
  `.signal(timeout())
  const totals = new Map<string, SpectrumTotals>()
  for (const row of rows) {
    const entry = totals.get(row.userId) ?? emptyTotals()
    const kind = row.kind === 'card' || row.kind === 'game' ? row.kind : kindOf[row.kind as ActivityKind]
    if (kind) entry[kind] += Number(row.amount)
    totals.set(row.userId, entry)
  }
  return totals
}

/** A goal's total and who helped, between its start and end. */
export async function readGoalProgress(config: DashboardConfig, guildId: string, metric: GoalMetric, start: Date, end: Date) {
  const sql = database(config)
  if (metric === 'game') {
    const rows = await sql<{ userId: string; amount: string }[]>`
      select user_id as "userId", count(*)::text as amount from prism.transactions
      where guild_id = ${guildId} and type = any(${gameTypes}) and created_at >= ${start} and created_at < ${end}
      group by user_id
    `.signal(timeout())
    return rows.map(row => ({ userId: row.userId, amount: Number(row.amount) }))
  }
  // Days are Bangkok dates; the period starts and ends at Bangkok midnight.
  const rows = await sql<{ userId: string; amount: string }[]>`
    select user_id as "userId", sum(amount)::text as amount from prism_community.activity_daily
    where guild_id = ${guildId} and kind = ${metric}
      and day >= (${start}::timestamptz at time zone 'Asia/Bangkok')::date and day < (${end}::timestamptz at time zone 'Asia/Bangkok')::date
    group by user_id
  `.signal(timeout())
  return rows.map(row => ({ userId: row.userId, amount: Number(row.amount) }))
}

/** /focus stats: the member's focus minutes today, this week (Monday to Sunday) and overall, and the week's top 10. */
export async function readFocusStats(config: DashboardConfig, guildId: string, userId: string) {
  const sql = database(config)
  const today = sql`(now() at time zone 'Asia/Bangkok')::date`
  const monday = sql`date_trunc('week', (now() at time zone 'Asia/Bangkok'))::date`
  const [[mine], top] = await Promise.all([
    sql<{ today: string; week: string; total: string }[]>`
      select coalesce(sum(amount) filter (where day = ${today}), 0)::text as today,
        coalesce(sum(amount) filter (where day >= ${monday}), 0)::text as week, coalesce(sum(amount), 0)::text as total
      from prism_community.activity_daily where guild_id = ${guildId} and user_id = ${userId} and kind = 'focus'
    `.signal(timeout()),
    sql<{ userId: string; minutes: string }[]>`
      select user_id as "userId", sum(amount)::text as minutes from prism_community.activity_daily
      where guild_id = ${guildId} and kind = 'focus' and day >= ${monday}
      group by user_id order by sum(amount) desc, user_id limit 10
    `.signal(timeout()),
  ])
  return {
    today: Number(mine?.today ?? 0), week: Number(mine?.week ?? 0), total: Number(mine?.total ?? 0),
    top: top.map(row => ({ userId: row.userId, minutes: Number(row.minutes) })),
  }
}
