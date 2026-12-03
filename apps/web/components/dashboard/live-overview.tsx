import { Activity, ArrowRight, Database, Hash, Radio, ShieldCheck, Tags, UsersRound } from 'lucide-react'
import Link from '@/components/i18n/link'
import { getLiveOverview, getMemberActivity } from '@/lib/dashboard/overview-health'
import { getMemberWorkerState } from '@/lib/dashboard/member-worker-health'
import { memberRelayConfigured } from '@/lib/dashboard/integration-status'
import { memberTrend, type MemberTrend } from '@/lib/dashboard/member-trend'
import { GuildSection } from './guild-details'
import styles from './dashboard.module.css'

const connections = {
  connected: 'Connected', 'access-required': 'Access required', unavailable: 'Unavailable', unconfigured: 'Not configured',
} as const
const gatewayLabels = { online: 'Online', offline: 'Offline', stale: 'Report expired', unknown: 'Not reported' } as const

function formatCount(value: number | null) {
  return value === null ? 'Unavailable' : new Intl.NumberFormat('en').format(value)
}

function trendNote(trend: MemberTrend) {
  switch (trend.state) {
    case 'needs-setup': return 'Joins/leaves: Needs setup (Member Worker relay)'
    case 'cant-check': return 'Joins/leaves: Can’t check'
    case 'no-events': return 'Joins/leaves: no events recorded in 7 days'
    case 'ready': return `Last 7 days: +${formatCount(trend.joined)} joined · −${formatCount(trend.left)} left`
  }
}

export async function LiveOverview({ guildId, viewerId, serverPath, analytics = false }: {
  guildId: string; viewerId: string; serverPath: string; analytics?: boolean
}) {
  const relay = memberRelayConfigured()
  const [live, history, worker] = await Promise.all([
    getLiveOverview(guildId, viewerId), relay ? getMemberActivity(guildId) : null, analytics ? null : getMemberWorkerState(),
  ])
  const workerLabels = { unconfigured: 'Needs setup', waiting: 'Awaiting first report', stale: 'Report expired',
    disconnected: 'Disconnected', online: 'Connected', unavailable: 'Unavailable' } as const
  const trend = memberTrend(relay, history)
  const setup = `${serverPath}?view=setup`
  const metrics = [
    { label: 'Members', value: formatCount(live.members), note: 'Approximate Discord count', extra: trendNote(trend), Icon: UsersRound },
    { label: 'Visible channels', value: formatCount(live.channels), note: 'Accessible to you and Prism', Icon: Hash },
    { label: 'Roles', value: formatCount(live.roles), note: live.managedRoles === null ? 'Excludes @everyone' : `${formatCount(live.managedRoles)} managed by integrations`, Icon: Tags },
  ]

  return (
    <GuildSection id="live-overview" title={analytics ? 'Discord snapshot' : 'Server status'} compact={!analytics}
      description="Current server data from Discord and the Prism gateway report." icon={Activity}>
      {!analytics && <dl className={`${styles.setupGrid} ${styles.statusPair}`}>
        <div className={styles.integrationPanel}>
          <dt className="flex items-center gap-2 text-sm font-semibold"><Radio size={16} aria-hidden /> Bot gateway</dt>
          <dd className={live.gateway.state === 'online' ? 'text-emerald-200' : 'text-zinc-200'}>
            {gatewayLabels[live.gateway.state]}{live.gateway.latencyMs !== null && ` · ${live.gateway.latencyMs} ms`}
          </dd>
        </div>
        <div className={styles.integrationPanel}>
          <dt className="flex items-center gap-2 text-sm font-semibold"><Database size={16} aria-hidden /> Discord API</dt>
          <dd className={live.connection === 'connected' ? 'text-emerald-200' : 'text-zinc-200'}>{connections[live.connection]}</dd>
        </div>
        {worker && <div className={styles.integrationPanel}>
          <dt className="flex items-center gap-2 text-sm font-semibold"><UsersRound size={16} aria-hidden /> Member Worker</dt>
          <dd className={worker === 'online' ? 'text-emerald-200' : 'text-zinc-200'}>{workerLabels[worker]}</dd>
        </div>}
      </dl>}
      <dl className={`${styles.setupGrid} ${analytics ? '' : styles.metricRow}`}>
        {metrics.map(({ label, value, note, extra, Icon }) => <div key={label} className={styles.setupCard}>
          <Icon size={18} className={`shrink-0 text-indigo-200 ${analytics ? '' : 'max-sm:hidden'}`} aria-hidden />
          <div className="min-w-0">
            <dt className="text-sm font-medium">{label}</dt>
            <dd className="mt-1 text-lg font-semibold tabular-nums">{value}</dd>
            <dd className={`muted mt-1 text-xs ${analytics ? '' : 'max-sm:hidden'}`}>{note}</dd>
            {extra && <dd className={`mt-1 text-xs ${trend.state === 'ready' ? 'text-cyan-100' : 'text-amber-200'}`}>{extra}</dd>}
          </div>
        </div>)}
      </dl>
      {!analytics && (live.gateway.state === 'offline' || live.gateway.state === 'stale') && (
        <p className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm text-amber-100">
          {live.gateway.state === 'offline' ? 'The server’s gateway shard reported a disconnect.' : 'The last gateway report has expired.'}{' '}
          <Link href="/status" className="underline underline-offset-4">Open service status</Link>
        </p>
      )}
      {live.connection !== 'connected' && <div className="rounded-lg border border-amber-300/20 bg-amber-300/5 p-3">
        <p className="text-sm text-amber-100">
          {live.connection === 'access-required' ? 'Prism could not access this server. Verify the installation and bot permissions.'
            : live.connection === 'unconfigured' ? 'The Discord bot connection has not been configured.'
              : 'Discord did not return current data. Reload to try again.'}
        </p>
        <Link prefetch={false} href={setup} className="inline-flex min-h-11 items-center gap-2 text-sm text-indigo-200 hover:text-white">
          <ShieldCheck size={17} aria-hidden /> Check permissions <ArrowRight size={15} aria-hidden />
        </Link>
      </div>}
    </GuildSection>
  )
}
