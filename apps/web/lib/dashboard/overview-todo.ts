import type { ModuleReadiness, ModuleStatus } from './readiness'
import type { SqlTag } from './overview-insights'
import { localize, type Locale } from '../i18n'

export type RunningGiveaway = { id: string; prize: string; endsAt: string; entries: number }
export type OverviewTodo = {
  /** Tickets not closed yet (open or claimed). */
  openTickets: number
  /** Tickets no staff member has claimed. */
  waitingTickets: number
  oldestWaitingAt: string | null
  giveaways: RunningGiveaway[]
}

const iso = (value: string | Date) => (value instanceof Date ? value : new Date(value)).toISOString()

/** Open tickets and running giveaways: the work a staff member would act on today. */
export async function readOverviewTodo(sql: SqlTag, guildId: string): Promise<OverviewTodo> {
  const [tickets, giveaways] = await Promise.all([
    sql<{ open: number; waiting: number; oldest: string | Date | null }>`
      select count(*) filter (where status <> 'closed')::int as open,
        count(*) filter (where status = 'open')::int as waiting,
        min(created_at) filter (where status = 'open') as oldest
      from prism.tickets where guild_id = ${guildId}
    `,
    sql<{ id: string; prize: string; ends_at: string | Date; entries: number }>`
      select g.id::text, g.prize, g.ends_at,
        (select count(*) from prism_community.giveaway_entries e where e.giveaway_id = g.id)::int as entries
      from prism_community.giveaways g
      where g.guild_id = ${guildId} and g.status = 'running'
      order by g.ends_at, g.id limit 3
    `,
  ])
  const row = tickets[0]
  return {
    openTickets: row?.open ?? 0,
    waitingTickets: row?.waiting ?? 0,
    oldestWaitingAt: row?.oldest ? iso(row.oldest) : null,
    giveaways: giveaways.map(item => ({ id: item.id, prize: item.prize, endsAt: iso(item.ends_at), entries: item.entries })),
  }
}

export type SetupStep = { id: string; name: string; view: string; status: ModuleStatus }

/** "8 of 10 ready": counts only the modules the server turned on, ready ones last so what needs work shows first. */
export function setupProgress(modules: ModuleReadiness[]) {
  const steps: SetupStep[] = modules.filter(module => module.enabled && module.status !== 'off')
    .map(({ id, name, view, status }) => ({ id, name, view, status }))
  const order: Record<ModuleStatus, number> = { 'needs-setup': 0, 'cant-check': 1, ready: 2, off: 3 }
  steps.sort((a, b) => order[a.status] - order[b.status])
  return { ready: steps.filter(step => step.status === 'ready').length, total: steps.length, steps }
}

/** "in 3 h", "in 12 min", "2 d ago": short enough for a list row. */
export function relativeTime(iso: string, now: number, locale: Locale) {
  const minutes = Math.round((new Date(iso).getTime() - now) / 60_000)
  const past = minutes < 0
  const size = Math.abs(minutes)
  const [value, th, en] = size < 60 ? [Math.max(1, size), 'นาที', 'min'] : size < 60 * 48 ? [Math.round(size / 60), 'ชม.', 'h'] : [Math.round(size / 1440), 'วัน', 'd']
  return past ? localize(locale, `${value} ${th}ที่แล้ว`, `${value} ${en} ago`) : localize(locale, `อีก ${value} ${th}`, `in ${value} ${en}`)
}
