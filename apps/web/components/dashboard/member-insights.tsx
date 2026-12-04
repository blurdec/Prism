import { ChartNoAxesCombined } from 'lucide-react'
import { getMemberActivity } from '@/lib/dashboard/overview-health'
import { GuildSection } from './guild-details'
import styles from './dashboard.module.css'

const number = new Intl.NumberFormat('en')
const date = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })

export async function MemberInsights({ guildId, compact = false }: { guildId: string; compact?: boolean }) {
  const history = await getMemberActivity(guildId)
  const totals = history?.reduce((result, row) => ({ joined: result.joined + row.joined, left: result.left + row.left }), { joined: 0, left: 0 })
  const peak = Math.max(1, ...(history?.map(row => Math.max(row.joined, row.left)) ?? []))

  return (
    <GuildSection id="member-insights" title={compact ? 'Membership activity' : 'Member growth'} compact={compact}
      description="Joins and departures received from the member relay in the last 7 UTC days." icon={ChartNoAxesCombined}
      mobileSummary={!compact ? undefined : !history ? <span className="muted">Can’t check</span> : !history.length ? <span className="muted">No events in 7 days</span>
        : <span>+{number.format(totals?.joined ?? 0)} joined · −{number.format(totals?.left ?? 0)} left</span>}>
      {!history ? <p className="muted text-sm">Member activity is unavailable. The dashboard could not query the event store.</p>
        : !history.length ? <p className="muted text-sm">No member events have been observed. Connect the Member Worker and verify a join or departure in Discord.</p>
        : <>
          <dl className={styles.statGrid}>
            <div>
              <dt className={styles.statLabel}>New members</dt>
              <dd className={styles.statValue}>{number.format(totals?.joined ?? 0)}</dd>
            </div>
            <div>
              <dt className={styles.statLabel}>Departures</dt>
              <dd className={styles.statValue}>{number.format(totals?.left ?? 0)}</dd>
            </div>
          </dl>
          {!compact && <div className="overflow-x-auto">
            <table className="w-full table-fixed text-left text-xs sm:text-sm">
              <caption className="sr-only">Observed Discord member events by UTC day</caption>
              <thead><tr><th scope="col" className="py-2">Day</th><th scope="col">Joined</th><th scope="col">Left</th><th scope="col">Members</th></tr></thead>
              <tbody className="divide-y divide-white/10">
                {history.map(row => <tr key={row.date}>
                  <th scope="row" className="py-2 font-normal">{date.format(new Date(row.date + 'T00:00:00Z'))}</th>
                  {(['joined', 'left'] as const).map(metric => <td key={metric} className="pr-2 tabular-nums">
                    {number.format(row[metric])}
                    <div aria-hidden="true" className={`mt-1 h-1 rounded-full ${metric === 'joined' ? 'bg-cyan-300' : 'bg-violet-300'}`} style={{ width: `${Math.round(row[metric] / peak * 100)}%` }} />
                  </td>)}
                  <td className="tabular-nums">{number.format(row.members)}</td>
                </tr>)}
              </tbody>
            </table>
          </div>}
          <p className="muted text-xs">Totals cover observed events only. Days without a report are omitted.</p>
        </>}
    </GuildSection>
  )
}
