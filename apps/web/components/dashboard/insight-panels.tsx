'use client'

import { useState } from 'react'
import { ticketDailyCsv, ticketRanges, type InviteInsights, type TicketInsights, type TicketRange } from '@/lib/dashboard/insights'
import { LoadState, Notice, useDashboardData } from './form-kit'

const numberFormat = new Intl.NumberFormat('en')
const dayFormat = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', timeZone: 'UTC' })
const dateLabel = (day: string) => dayFormat.format(new Date(day + 'T00:00:00Z'))

function Metrics({ items }: { items: [string, number | string][] }) {
  return <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
    {items.map(([label, value]) => <div key={label} className="min-w-0 rounded-xl border border-white/10 p-3">
      <dt className="muted text-xs">{label}</dt>
      <dd className="mt-1 break-words text-lg font-semibold tabular-nums">{typeof value === 'number' ? numberFormat.format(value) : value}</dd>
    </div>)}
  </dl>
}

function resolutionLabel(seconds: number | null) {
  if (seconds === null) return 'No closed tickets'
  if (seconds < 60) return 'Under 1 minute'
  const minutes = Math.round(seconds / 60)
  if (minutes < 60) return numberFormat.format(minutes) + ' min'
  const hours = Math.round(seconds / 3600)
  return hours < 24 ? numberFormat.format(hours) + ' hr' : numberFormat.format(Math.round(seconds / 8640) / 10) + ' days'
}

function TicketReport({ guildId, period }: { guildId: string; period: TicketRange }) {
  const [reload, setReload] = useState(0)
  const query = new URLSearchParams({ guildId, days: String(period) })
  const { data, error } = useDashboardData<TicketInsights>('/api/dashboard/ticket-insights?' + query, reload)
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  const peak = Math.max(1, ...data.days.map(day => Math.max(day.opened, day.closed)))
  const opened = data.days.reduce((sum, day) => sum + day.opened, 0)
  const closed = data.days.reduce((sum, day) => sum + day.closed, 0)

  return <div className="grid min-w-0 gap-4">
    <Metrics items={[['Waiting for a claim now', data.unassigned], ['Claimed now', data.claimed],
      ['Median time to close', resolutionLabel(data.medianResolutionSeconds)]]} />
    <Metrics items={[['Median time to first claim', data.medianClaimSeconds === null ? 'No claims yet' : resolutionLabel(data.medianClaimSeconds)], ['Unclaimed over 24 hours', data.unclaimedOver24h],
      ['Average rating', data.ratingAverage === null ? '—' : `${data.ratingAverage} / 5 (${numberFormat.format(data.ratingCount)})`]]} />
    <p className="muted text-xs">Resolution time covers tickets closed during this period; time to first claim covers tickets opened in it. Ratings come from the 1–5 DM sent to the member when a ticket closes. Daily totals use UTC and include today.</p>
    {opened + closed === 0 ? <Notice>No ticket activity in this period.</Notice> : <figure className="grid min-w-0 gap-2">
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
        <span><span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-sm bg-cyan-300" />Opened {numberFormat.format(opened)}</span>
        <span><span aria-hidden="true" className="mr-1.5 inline-block size-2 rounded-sm bg-violet-400" />Closed {numberFormat.format(closed)}</span>
      </figcaption>
      <div aria-hidden="true" className="flex h-24 min-w-0 items-end gap-px border-b border-white/15 sm:h-32">
        {data.days.map(day => <div key={day.day} className="flex h-full min-w-0 flex-1 items-end gap-px">
          <span className="min-w-0 flex-1 rounded-t-sm bg-cyan-300" style={{ height: day.opened / peak * 100 + '%' }} />
          <span className="min-w-0 flex-1 rounded-t-sm bg-violet-400" style={{ height: day.closed / peak * 100 + '%' }} />
        </div>)}
      </div>
      <div aria-hidden="true" className="muted flex justify-between text-xs">
        <span>{data.days[0] && dateLabel(data.days[0].day)}</span>
        <span>{dateLabel(data.days.at(-1)!.day)}</span>
      </div>
      <details className="rounded-xl border border-white/10 p-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium">Daily totals</summary>
        <div className="max-h-72 overflow-auto">
          <table className="w-full table-fixed text-sm">
            <thead><tr><th scope="col" className="text-left">Date (UTC)</th><th scope="col" className="text-right">Opened</th><th scope="col" className="text-right">Closed</th></tr></thead>
            <tbody>{data.days.map(day => <tr key={day.day} className="border-t border-white/10">
              <th scope="row" className="py-1 text-left font-normal">{dateLabel(day.day)}</th>
              <td className="text-right tabular-nums">{numberFormat.format(day.opened)}</td>
              <td className="text-right tabular-nums">{numberFormat.format(day.closed)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="button min-h-11" onClick={() => setReload(value => value + 1)}>Refresh report</button>
      <a className="button min-h-11" href={'data:text/csv;charset=utf-8,' + encodeURIComponent(ticketDailyCsv(data.days))}
        download={'prism-ticket-totals-' + period + 'd.csv'}>Download daily CSV</a>
    </div>
  </div>
}

export function TicketInsightsPanel({ guildId }: { guildId: string }) {
  const [period, setPeriod] = useState<TicketRange>(30)
  return <div className="grid min-w-0 gap-4">
    <fieldset className="flex flex-wrap gap-2">
      <legend className="mb-2 text-sm font-medium">Reporting period</legend>
      {ticketRanges.map(days => <button key={days} type="button" aria-pressed={days === period}
        className={days === period ? 'button button-primary min-h-11' : 'button min-h-11'} onClick={() => setPeriod(days)}>{days} days</button>)}
    </fieldset>
    <TicketReport key={period} guildId={guildId} period={period} />
  </div>
}

export function InviteInsightsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [showAll, setShowAll] = useState(false)
  const { data, error } = useDashboardData<InviteInsights>('/api/dashboard/invite-insights?' + new URLSearchParams({ guildId }), reload)
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  return <div className="grid min-w-0 gap-4">
    <Metrics items={[['Active invite links', data.links], ['Uses on active links', data.uses], ['Uses with no inviter returned', data.unknownUses]]} />
    <p className="muted text-sm">These counts are for active invite links returned by Discord. Deleted and expired links and individual join history are unavailable in this report.</p>
    {data.links === 0 ? <Notice>Discord returned no active invite links.</Notice> :
      <ul className="divide-y divide-white/10 rounded-xl border border-white/10" aria-label="Invite link usage by inviter">
        {(showAll ? data.inviters : data.inviters.slice(0, 20)).map(inviter =>
          <li key={inviter.id} className="flex items-center justify-between gap-3 p-3 text-sm">
            <span className="min-w-0 break-all">{inviter.name}<span className="muted block text-xs">{numberFormat.format(inviter.links)} links</span></span>
            <span className="shrink-0 tabular-nums">{numberFormat.format(inviter.uses)} uses</span>
          </li>)}
        {data.unknownLinks > 0 && <li className="flex flex-wrap justify-between gap-2 p-3 text-sm">
          <span>Inviter unavailable <span className="muted text-xs">({numberFormat.format(data.unknownLinks)} links)</span></span>
          <span>{numberFormat.format(data.unknownUses)} uses</span>
        </li>}
      </ul>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="button min-h-11" onClick={() => setReload(value => value + 1)}>Refresh invites</button>
      {data.inviters.length > 20 && <button type="button" className="button min-h-11" aria-expanded={showAll}
        onClick={() => setShowAll(value => !value)}>{showAll ? 'Show top 20' : 'Show all inviters'}</button>}
    </div>
  </div>
}
