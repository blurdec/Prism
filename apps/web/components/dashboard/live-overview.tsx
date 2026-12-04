import { Activity, ArrowRight, Hash, Tags, UsersRound } from 'lucide-react'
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
      {!analytics && <dl className={styles.statGrid}>
        {[
          { label: 'Bot gateway', value: `${gatewayLabels[live.gateway.state]}${live.gateway.latencyMs !== null ? ` · ${live.gateway.latencyMs} ms` : ''}`,
            tone: live.gateway.state === 'online' ? 'ok' : live.gateway.state === 'offline' ? 'bad' : 'idle' },
          { label: 'Discord API', value: connections[live.connection], tone: live.connection === 'connected' ? 'ok' : live.connection === 'unavailable' ? 'bad' : 'idle' },
          ...(worker ? [{ label: 'Member Worker', value: workerLabels[worker], tone: worker === 'online' ? 'ok' : worker === 'disconnected' ? 'bad' : 'idle' }] : []),
        ].map(item => <div key={item.label}>
          <dt className={styles.statLabel}>{item.label}</dt>
          <dd className="mt-1 flex items-center gap-2 text-sm font-medium"><span className={styles.dot} data-tone={item.tone} aria-hidden />{item.value}</dd>
        </div>)}
      </dl>}
      <dl className={styles.statGrid}>
        {metrics.map(({ label, value, note, extra }) => <div key={label}>
          <dt className={styles.statLabel}>{label}</dt>
          <dd className={value === 'Unavailable' ? 'mt-1 text-sm font-medium text-zinc-400' : styles.statValue}>{value}</dd>
          <dd className={`${styles.statNote} ${analytics ? '' : 'max-sm:hidden'}`}>{note}</dd>
          {extra && <dd className={`${styles.statNote} ${trend.state === 'ready' ? '' : '!text-amber-200/80'}`}>{extra}</dd>}
        </div>)}
      </dl>
      {!analytics && (live.gateway.state === 'offline' || live.gateway.state === 'stale') && (
        <p className={styles.callout}>
          <span>{live.gateway.state === 'offline' ? 'The server’s gateway shard reported a disconnect.' : 'The last gateway report has expired.'}</span>
          <Link href="/status" className={styles.rowLink}>Open service status <ArrowRight size={14} aria-hidden /></Link>
        </p>
      )}
      {live.connection !== 'connected' && <div className={styles.callout}>
        <p>
          {live.connection === 'access-required' ? 'Prism could not access this server. Verify the installation and bot permissions.'
            : live.connection === 'unconfigured' ? 'The Discord bot connection has not been configured.'
              : 'Discord did not return current data. Reload to try again.'}
        </p>
        <Link prefetch={false} href={setup} className={styles.rowLink}>Check permissions <ArrowRight size={14} aria-hidden /></Link>
      </div>}
    </GuildSection>
  )
}
