import 'server-only'
import { databaseTls } from '../supabase/database-tls'
import postgres from 'postgres'
import type { DashboardActivity, DashboardDay, DashboardSettings, DashboardStats } from '@/types/dashboard'
import type { DashboardConfig } from './config'
import { readSettings } from './settings'

let connection: ReturnType<typeof postgres> | undefined

export function database(config: DashboardConfig) {
  connection ??= postgres(config.databaseUrl, {
    prepare: false,
    fetch_types: false,
    max: 2,
    max_pipeline: 1,
    idle_timeout: 15,
    connect_timeout: 5,
    queue_timeout: 5,
    query_timeout: 5,
    ssl: databaseTls(new URL(config.databaseUrl).hostname),
  })
  return connection
}

interface DashboardRow {
  settings: unknown
  wallets: string
  credits: string
  members_with_xp: string
  open_tickets: string
  owned_cards: string
  active_alerts: string
  daily: DashboardDay[]
  activity: DashboardActivity[]
}

export async function readGuildDashboard(config: DashboardConfig, guildId: string): Promise<{ settings: DashboardSettings; stats: DashboardStats } | null> {
  const sql = database(config)
  const [row] = await sql<DashboardRow[]>`
    with bounds as (
      select (statement_timestamp() at time zone 'Asia/Bangkok')::date as today
    ), days as (
      select today - 6 + day_offset as day
      from bounds, generate_series(0, 6) as offsets(day_offset)
    ), transactions_daily as (
      select (created_at at time zone 'Asia/Bangkok')::date as day,
        count(*)::int as credits, count(*) filter (where type = 'game_start')::int as games
      from neon.transactions, bounds
      where guild_id = ${guildId}::neon.snowflake
        and created_at >= ((today - 6)::timestamp at time zone 'Asia/Bangkok')
        and created_at < ((today + 1)::timestamp at time zone 'Asia/Bangkok')
      group by 1
    ), tickets_daily as (
      select (created_at at time zone 'Asia/Bangkok')::date as day, count(*)::int as tickets
      from neon.tickets, bounds
      where guild_id = ${guildId}::neon.snowflake
        and created_at >= ((today - 6)::timestamp at time zone 'Asia/Bangkok')
        and created_at < ((today + 1)::timestamp at time zone 'Asia/Bangkok')
      group by 1
    )
    select g.settings_json as settings,
      (select count(*)::text from neon.wallets w where w.guild_id = g.guild_id) as wallets,
      (select coalesce(sum(w.balance::numeric + w.bank_balance), 0)::text from neon.wallets w where w.guild_id = g.guild_id) as credits,
      (select count(*)::text from neon.member_levels m where m.guild_id = g.guild_id and m.xp > 0) as members_with_xp,
      (select count(*)::text from neon.tickets t where t.guild_id = g.guild_id and t.status in ('open', 'closing')) as open_tickets,
      (select count(*)::text from neon.user_cards c where c.guild_id = g.guild_id) as owned_cards,
      -- Count rules the dispatcher reads (prism_notifications); neon.social_alerts is a legacy view it never uses.
      ((select count(*) from prism_notifications.twitch_rules r where r.guild_id = g.guild_id::text and r.enabled)
        + (select count(*) from prism_notifications.external_rules r where r.guild_id = g.guild_id::text and r.enabled))::text as active_alerts,
      (select jsonb_agg(jsonb_build_object('date', to_char(d.day, 'YYYY-MM-DD'), 'credits', coalesce(tx.credits, 0),
        'games', coalesce(tx.games, 0), 'tickets', coalesce(t.tickets, 0), 'tracks', null) order by d.day)
        from days d left join transactions_daily tx using (day) left join tickets_daily t using (day)) as daily,
      (select coalesce(jsonb_agg(jsonb_build_object('id', a.id::text, 'eventType', a.event_type, 'createdAt', a.created_at)
        order by a.created_at desc, a.id desc), '[]'::jsonb)
        from (select id, event_type, created_at from neon.audit_logs where guild_id = g.guild_id and event_type not like 'serverlog.%' order by created_at desc, id desc limit 8) a) as activity
    from neon.guilds g where g.guild_id = ${guildId}::neon.snowflake
  `
  if (!row) return null

  return {
    settings: readSettings(row.settings),
    stats: {
      wallets: row.wallets, credits: row.credits, membersWithXp: row.members_with_xp, openTickets: row.open_tickets,
      ownedCards: row.owned_cards, activeAlerts: row.active_alerts, activityLast7Days: row.daily,
      transactionsLast7Days: row.daily.map(day => String(day.credits)), activity: row.activity,
    },
  }
}

/** Dashboard Settings → Music, without the stats query. A server Prism has never seen is off. */
export async function readMusicEnabled(config: DashboardConfig, guildId: string) {
  const [row] = await database(config)<{ enabled: boolean | null }[]>`
    select (settings_json->>'musicEnabled')::boolean as enabled from neon.guilds where guild_id = ${guildId}::neon.snowflake
  `.signal(AbortSignal.timeout(2500))
  return row?.enabled === true
}

export async function updateGuildDashboardSettings(config: DashboardConfig, guildId: string, userId: string, changes: Partial<DashboardSettings>) {
  const sql = database(config)
  const [row] = await sql<{ settings_json: unknown }[]>`
    with updated as (
      update neon.guilds set settings_json = settings_json || ${sql.json(changes)}::jsonb
      where guild_id = ${guildId}::neon.snowflake returning guild_id, settings_json
    ), logged as (
      insert into neon.audit_logs (guild_id, actor_id, event_type, details)
      select guild_id, ${userId}::neon.snowflake, 'dashboard.settings_updated', jsonb_build_object('keys', ${sql.json(Object.keys(changes))}::jsonb)
      from updated
    )
    select settings_json from updated
  `
  return row ? readSettings(row.settings_json) : null
}
