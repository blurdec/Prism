import { AlertTriangle, ArrowRight, BellRing, CircleCheck, History, ShieldCheck, ShieldQuestion } from 'lucide-react'
import Link from '@/components/i18n/link'
import { getMemberWorkerState } from '@/lib/dashboard/member-worker-health'
import { liveAlertProviders } from '@/lib/dashboard/integration-status'
import { collectAttention, permissionIssueCount, type AttentionItem, type CheckResult } from '@/lib/dashboard/needs-attention'
import { getAutoModState, getLiveOverview, getMemberNames, getPermissionAudit } from '@/lib/dashboard/overview-health'
import { dashboardConfig } from '@/lib/dashboard/config'
import { database } from '@/lib/dashboard/database'
import { deliverySummary, loadOverviewInsights, type AccountDelivery, type AdminChange, type Loaded, type SqlTag } from '@/lib/dashboard/overview-insights'
import type { DashboardData } from '@/types/dashboard'
import type { PermissionIssue } from '@/lib/dashboard/permission-audit'
import { auditEventLabel, GuildSection } from './guild-details'

const statusLabels: Record<AttentionItem['status'], string> = {
  'needs-setup': 'Needs setup', 'not-reported': 'Not reported', 'cant-check': 'Can’t check', issue: 'Action needed',
}
const when = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

function linkClass() {
  return 'inline-flex min-h-11 items-center gap-1 text-sm font-medium text-indigo-200 hover:text-white'
}

export function permissionSummaryText(result: CheckResult<PermissionIssue[]>) {
  const count = permissionIssueCount(result)
  if (count === null) return result.state === 'unconfigured' ? 'Needs setup' : 'Can’t check'
  return count === 0 ? 'No issues' : `${count} ${count === 1 ? 'issue' : 'issues'}`
}

export async function NeedsAttention({ guildId, viewerId, serverPath }: { guildId: string; viewerId: string; serverPath: string }) {
  const [live, automod, permissions, memberWorker] = await Promise.all([
    getLiveOverview(guildId, viewerId), getAutoModState(guildId), getPermissionAudit(guildId, viewerId), getMemberWorkerState(),
  ])
  const items = collectAttention({
    serverPath, gateway: live.gateway.state, memberWorker,
    automod, liveProviders: liveAlertProviders(), permissions,
  })
  const summary = permissionSummaryText(permissions)

  return (
    <GuildSection id="needs-attention" title="Needs attention" compact description="Setup gaps and issues found for this server, with a link to fix each one." icon={AlertTriangle}>
      <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-indigo-300/15 bg-[#10121c] px-3.5 py-1">
        <span className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} aria-hidden className="text-indigo-200" /> Permission check</span>
        <Link href={`${serverPath}?view=setup`} prefetch={false} className={linkClass()}>
          <span className={permissionIssueCount(permissions) === 0 ? 'text-emerald-200' : 'text-amber-200'}>{summary}</span> <ArrowRight size={14} aria-hidden />
        </Link>
      </div>
      {items.length === 0 ? (
        <p className="flex items-center gap-2 rounded-lg border border-emerald-300/20 bg-emerald-300/5 p-3 text-sm text-emerald-100" role="status">
          <CircleCheck size={17} aria-hidden /> Everything checked is working. Nothing needs attention.
        </p>
      ) : (
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {items.map(item => (
            <li key={item.id} className="grid gap-0.5 px-3 py-2 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-3 sm:p-3">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  {item.title}
                  <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${item.status === 'issue' ? 'border-amber-300/30 text-amber-200' : 'border-white/15 text-zinc-300'}`}>{statusLabels[item.status]}</span>
                </p>
                <p className="muted mt-1 text-sm max-sm:hidden">{item.detail}</p>
              </div>
              <Link href={item.href} prefetch={false} className={linkClass()}>{item.linkLabel} <ArrowRight size={14} aria-hidden /></Link>
            </li>
          ))}
        </ul>
      )}
    </GuildSection>
  )
}

function issueText(issue: PermissionIssue) {
  switch (issue.kind) {
    case 'missing-permission': return { title: 'Prism is missing server permissions', detail: `Grant ${issue.permissions.join(', ')} to Prism’s role in Server Settings → Roles.` }
    case 'role-below': return { title: `Prism’s role is below ${issue.roles.length} assignable ${issue.roles.length === 1 ? 'role' : 'roles'}`, detail: `Move Prism’s role above ${issue.roles.slice(0, 5).join(', ')}${issue.roles.length > 5 ? ` and ${issue.roles.length - 5} more` : ''} so it can manage ${issue.roles.length === 1 ? 'it' : 'them'}.` }
    case 'admin-roles': return { title: `${issue.count} roles have Administrator`, detail: `Review ${issue.roles.slice(0, 5).join(', ')}${issue.roles.length > 5 ? ` and ${issue.roles.length - 5} more` : ''}. Administrator bypasses every channel permission.` }
    case 'dangerous-bot-role': return { title: `Bot role “${issue.role}” has risky permissions`, detail: `${issue.permissions.join(', ')}. Remove what the integration doesn’t need.` }
  }
}

/** Server-rendered audit for the Setup & permissions page. Overview reads the same result via getPermissionAudit. */
export async function PermissionAudit({ guildId, viewerId }: { guildId: string; viewerId: string }) {
  const result = await getPermissionAudit(guildId, viewerId)
  return (
    <div className="rounded-xl border border-indigo-300/20 bg-indigo-400/5 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Roles and permissions</h3>
          <p className="muted mt-1 text-sm">Prism’s server permissions, role order, Administrator roles, and other bots’ roles.</p>
        </div>
        <span className="text-sm font-semibold">{permissionSummaryText(result)}</span>
      </div>
      {result.state !== 'ready' ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-amber-100"><ShieldQuestion size={16} aria-hidden />
          {result.state === 'unconfigured' ? 'The Discord bot connection is not configured, so permissions can’t be checked.' : 'Discord did not return Prism’s roles. Verify Prism is installed and try again.'}
        </p>
      ) : result.value.length === 0 ? (
        <p className="mt-3 flex items-center gap-2 text-sm text-emerald-100"><CircleCheck size={16} aria-hidden /> No permission issues found.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {result.value.map((issue, index) => {
            const text = issueText(issue)
            return <li key={issue.kind + index} className="min-w-0 rounded-lg border border-amber-300/20 bg-amber-300/5 p-3 text-sm">
              <p className="break-words font-semibold text-amber-100">{text.title}</p>
              <p className="muted mt-1 break-words">{text.detail}</p>
            </li>
          })}
        </ul>
      )}
    </div>
  )
}

function Unloaded({ state, what }: { state: 'unconfigured' | 'unavailable'; what: string }) {
  return <p className="muted text-sm">{state === 'unconfigured' ? `Needs setup. The database connection is not configured, so ${what} can’t be shown.` : `Can’t check. The dashboard could not read ${what}. Reload to try again.`}</p>
}

export async function AdminChanges({ guildId, serverPath, changes }: { guildId: string; serverPath: string; changes: Loaded<AdminChange[]> }) {
  const names = changes.state === 'ready' ? await getMemberNames(guildId, changes.value.map(change => change.actorId).join(',')) : {}
  return (
    <GuildSection id="admin-changes" title="Recent changes by admins" compact description="The latest changes recorded in the Activity log." icon={History}
      mobileSummary={changes.state !== 'ready' ? <span className="muted">{changes.state === 'unconfigured' ? 'Needs setup' : 'Can’t check'}</span>
        : changes.value.length === 0 ? <span className="muted">No changes recorded</span>
          : <span>{changes.value.length} recent {changes.value.length === 1 ? 'change' : 'changes'} · latest {when.format(new Date(changes.value[0]!.createdAt))}</span>}>
      {changes.state !== 'ready' ? <Unloaded state={changes.state} what="recent changes" />
        : changes.value.length === 0 ? <p className="muted text-sm">No admin changes have been recorded for this server.</p>
          : <ul className="divide-y divide-white/10">
            {changes.value.map(change => <li key={change.id} className="grid gap-0.5 py-2.5 text-sm">
              <span className="break-words"><span className="font-semibold">{names[change.actorId] ?? `User ${change.actorId}`}</span> · {auditEventLabel(change.eventType, 'en')}</span>
              <time className="muted text-xs" dateTime={change.createdAt}>{when.format(new Date(change.createdAt))}</time>
            </li>)}
          </ul>}
      <Link href={`${serverPath}?view=activity`} prefetch={false} className={linkClass()}>Open Activity log <ArrowRight size={14} aria-hidden /></Link>
    </GuildSection>
  )
}

const deliveryLabels = { sent: 'Sent', failed: 'Failed', uncertain: 'Unconfirmed', pending: 'Queued', sending: 'Sending' } as const
const platformLabels: Record<string, string> = { twitch: 'Twitch', youtube: 'YouTube', tiktok: 'TikTok' }

export function AlertDeliveries({ serverPath, deliveries }: { serverPath: string; deliveries: Loaded<AccountDelivery[]> }) {
  const summary = deliveries.state === 'ready' ? deliverySummary(deliveries.value) : null
  return (
    <GuildSection id="alert-deliveries" title="Live alert deliveries" compact description="Latest delivery result for each account, from the alert queue." icon={BellRing}
      mobileSummary={deliveries.state !== 'ready' ? <span className="muted">{deliveries.state === 'unconfigured' ? 'Needs setup' : 'Can’t check'}</span>
        : !summary || deliveries.value.length === 0 ? <span className="muted">No accounts set up</span>
          : <span>{summary.activeAccounts} active · {summary.sent} sent · <span className={summary.failed ? 'text-rose-200' : ''}>{summary.failed} failed</span></span>}>
      {deliveries.state !== 'ready' ? <Unloaded state={deliveries.state} what="alert deliveries" />
        : deliveries.value.length === 0 ? <p className="muted text-sm">No live alert accounts are set up for this server.</p>
          : <>
            <p className="text-sm">{summary!.activeAccounts} active {summary!.activeAccounts === 1 ? 'account' : 'accounts'} · {summary!.sent} sent · {summary!.failed} failed</p>
            <ul className="divide-y divide-white/10">
              {deliveries.value.slice(0, 6).map(row => <li key={row.platform + ':' + row.source} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-2.5 text-sm">
                <span className="min-w-0 break-words">{platformLabels[row.platform] ?? row.platform} · {row.source}{!row.enabled && <span className="muted"> (paused)</span>}</span>
                <span className={row.state === 'sent' ? 'text-emerald-200' : row.state === 'failed' || row.state === 'uncertain' ? 'text-rose-200' : 'muted'}>
                  {row.state ? deliveryLabels[row.state] : 'No deliveries yet'}
                  {row.updatedAt && <time className="muted ml-2 text-xs" dateTime={row.updatedAt}>{when.format(new Date(row.updatedAt))}</time>}
                </span>
              </li>)}
            </ul>
          </>}
      <Link href={`${serverPath}?view=notifications`} prefetch={false} className={linkClass()}>Open Live alerts <ArrowRight size={14} aria-hidden /></Link>
    </GuildSection>
  )
}

export async function OverviewActivity({ data, serverPath }: { data: Pick<DashboardData, 'viewer' | 'guilds' | 'selectedGuild'>; serverPath: string }) {
  const config = dashboardConfig()
  const insights = await loadOverviewInsights(data, config ? database(config) as unknown as SqlTag : null)
  if (!insights || !data.selectedGuild) return null
  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      <AdminChanges guildId={data.selectedGuild.id} serverPath={serverPath} changes={insights.adminChanges} />
      <AlertDeliveries serverPath={serverPath} deliveries={insights.deliveries} />
    </div>
  )
}
