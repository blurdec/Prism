import 'server-only'
import { generateText } from 'ai'
import type { DashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { cleanSummary, isQuiet, quietText, summaryCooldownMinutes, summaryModel, summaryPrompt, type SummaryLocale, type SummarySignals, type Window } from './ai-summary'

type Sql = ReturnType<typeof database>
const timeout = () => AbortSignal.timeout(3_000)
const window = (row: { current: number; previous: number } | undefined): Window => ({ current: row?.current ?? 0, previous: row?.previous ?? 0 })
// A section that cannot be read (missing table, timeout) is reported as null instead of failing the summary.
const optional = <T,>(promise: PromiseLike<T>) => Promise.resolve(promise).catch(() => null)

/** Aggregate counts only, for the last 7 days and the 7 days before. */
export async function readSummarySignals(sql: Sql, guildId: string): Promise<SummarySignals> {
  const [members, tickets, suggestions, forms, events] = await Promise.all([
    optional(sql<{ joined: number; left: number; total: number | null }[]>`
      select count(*) filter (where kind = 'join')::int as joined, count(*) filter (where kind = 'leave')::int as left,
        (array_agg(member_count order by received_at desc))[1] as total
      from prism_greetings.member_activity where guild_id = ${guildId} and received_at >= now() - interval '7 days'
    `.signal(timeout())),
    optional(sql<{ opened_current: number; opened_previous: number; closed_current: number; closed_previous: number; open: number; stale: number }[]>`
      select count(*) filter (where created_at >= now() - interval '7 days')::int as opened_current,
        count(*) filter (where created_at < now() - interval '7 days' and created_at >= now() - interval '14 days')::int as opened_previous,
        count(*) filter (where status = 'closed' and closed_at >= now() - interval '7 days')::int as closed_current,
        count(*) filter (where status = 'closed' and closed_at < now() - interval '7 days' and closed_at >= now() - interval '14 days')::int as closed_previous,
        count(*) filter (where status in ('open', 'claimed'))::int as open,
        count(*) filter (where status = 'open' and created_at < now() - interval '24 hours')::int as stale
      from prism.tickets where guild_id = ${guildId} and owner_id is not null
    `.signal(timeout())),
    optional(sql<{ current: number; previous: number; pending: number }[]>`
      select count(*) filter (where created_at >= now() - interval '7 days')::int as current,
        count(*) filter (where created_at < now() - interval '7 days' and created_at >= now() - interval '14 days')::int as previous,
        count(*) filter (where status = 'pending')::int as pending
      from prism_community.suggestions where guild_id = ${guildId}
    `.signal(timeout())),
    optional(sql<{ current: number; previous: number; pending: number }[]>`
      select count(*) filter (where created_at >= now() - interval '7 days')::int as current,
        count(*) filter (where created_at < now() - interval '7 days' and created_at >= now() - interval '14 days')::int as previous,
        count(*) filter (where status = 'pending')::int as pending
      from prism_community.form_submissions where guild_id = ${guildId}
    `.signal(timeout())),
    optional(sql<{ type: string; count: number }[]>`
      select event_type as type, count(*)::int as count from prism.audit_logs
      where guild_id = ${guildId} and created_at >= now() - interval '7 days' and event_type <> 'ai.summary_generated'
      group by event_type order by count desc, event_type limit 10
    `.signal(timeout())),
  ])
  const ticket = tickets?.[0]
  return {
    members: members?.[0] ? { joined: members[0].joined, left: members[0].left, total: members[0].total } : null,
    tickets: ticket ? {
      opened: { current: ticket.opened_current, previous: ticket.opened_previous },
      closed: { current: ticket.closed_current, previous: ticket.closed_previous },
      open: ticket.open, unclaimedOver24h: ticket.stale,
    } : null,
    suggestions: suggestions ? { created: window(suggestions[0]), pending: suggestions[0]?.pending ?? 0 } : null,
    forms: forms ? { submitted: window(forms[0]), pending: forms[0]?.pending ?? 0 } : null,
    events: events ? events.map(row => ({ type: row.type, count: row.count })) : null,
  }
}

/** Seconds until this server may ask again, or null. One summary per server every few minutes keeps the cost bounded. */
export async function summaryCooldown(sql: Sql, guildId: string) {
  const [row] = await sql<{ wait: number | null }[]>`
    select ceil(extract(epoch from max(created_at) + make_interval(mins => ${summaryCooldownMinutes}) - now()))::int as wait
    from prism.audit_logs where guild_id = ${guildId} and event_type = 'ai.summary_generated'
      and created_at > now() - make_interval(mins => ${summaryCooldownMinutes})
  `.signal(timeout())
  return row?.wait && row.wait > 0 ? row.wait : null
}

/** AI Gateway signs in with AI_GATEWAY_API_KEY, or with the deployment's own OIDC token on Vercel. */
export const summaryConfigured = () => !!process.env.AI_GATEWAY_API_KEY?.trim() || !!process.env.VERCEL_ENV

export type SummaryResult = { text: string; generated: boolean; model: string | null; signals: SummarySignals }

export async function writeSummary(config: DashboardConfig, guildId: string, locale: SummaryLocale,
  generate: typeof generateText = generateText): Promise<SummaryResult> {
  const signals = await readSummarySignals(database(config), guildId)
  if (isQuiet(signals)) return { text: quietText(locale), generated: false, model: null, signals }
  const { system, prompt } = summaryPrompt(signals, locale)
  const result = await generate({ model: summaryModel, system, prompt, maxOutputTokens: 600, abortSignal: AbortSignal.timeout(20_000) })
  const text = cleanSummary(result.text)
  if (!text) throw new Error('Empty summary')
  return { text, generated: true, model: summaryModel, signals }
}
