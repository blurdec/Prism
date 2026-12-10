import type { MemberWorkerState } from './member-worker-health'
import type { PermissionIssue } from './permission-audit'

export type CheckResult<T> = { state: 'ready'; value: T } | { state: 'unconfigured' } | { state: 'unavailable' }
export type GatewayState = 'online' | 'offline' | 'stale' | 'unknown'
export type AttentionItem = {
  id: 'gateway' | 'member-relay' | 'automod' | 'live-providers' | 'permissions'
  status: 'needs-setup' | 'not-reported' | 'cant-check' | 'issue'
  title: string
  detail: string
  href: string
  linkLabel: string
}

export type AttentionInput = {
  serverPath: string
  gateway: GatewayState
  memberWorker: MemberWorkerState
  automod: CheckResult<{ kind: string; enabled: boolean }[]>
  liveProviders: { name: string; configured: boolean }[]
  permissions: CheckResult<PermissionIssue[]>
}

const automodNames: Record<string, string> = { content: 'Spam content', mentions: 'Mention spam', scam: 'Scam links' }

export function permissionIssueCount(result: CheckResult<PermissionIssue[]>) {
  return result.state === 'ready' ? result.value.length : null
}

export function collectAttention(input: AttentionInput): AttentionItem[] {
  const view = (id: string) => `${input.serverPath}?view=${id}`
  const items: AttentionItem[] = []

  if (input.gateway !== 'online') items.push({
    id: 'gateway', status: input.gateway === 'offline' ? 'issue' : 'not-reported',
    title: input.gateway === 'offline' ? 'Gateway shard is disconnected' : input.gateway === 'stale' ? 'Gateway report expired' : 'Gateway not reported',
    detail: input.gateway === 'unknown' ? 'No shard report has reached the dashboard. Configure the Worker status token to report gateway health.'
      : 'Check the Worker host and service status.',
    href: '/status', linkLabel: 'Open service status',
  })

  if (input.memberWorker === 'unconfigured') items.push({
    id: 'member-relay', status: 'needs-setup', title: 'Member Worker not connected',
    detail: 'Set the member relay token on Vercel and the Member Worker, and enable Server Members Intent, before Welcome, Goodbye, and member counts can run.',
    href: view('welcome'), linkLabel: 'Open Welcome setup',
  })

  if (input.memberWorker !== 'online' && input.memberWorker !== 'unconfigured') {
    const reports = {
      waiting: ['not-reported', 'Awaiting the first Member Worker report'],
      stale: ['not-reported', 'Member Worker report expired'],
      disconnected: ['issue', 'Member Worker disconnected from Discord'],
      unavailable: ['cant-check', 'Member Worker status unavailable'],
    } as const
    const [status, title] = reports[input.memberWorker]
    items.push({ id: 'member-relay', status, title, detail: 'Check the member process on the bot host and its connection to the Prism relay.',
      href: view('welcome'), linkLabel: 'Open Welcome setup' })
  }

  if (input.automod.state !== 'ready') items.push({
    id: 'automod', status: 'cant-check', title: 'AutoMod rules can’t be checked',
    detail: input.automod.state === 'unconfigured' ? 'The Discord bot connection is not configured.' : 'Discord did not return AutoMod rules. Prism may need Manage Server.',
    href: view('anti-spam'), linkLabel: 'Open Anti-spam',
  })
  else {
    const off = input.automod.value.filter(rule => !rule.enabled).map(rule => automodNames[rule.kind] ?? rule.kind)
    if (off.length) items.push({
      id: 'automod', status: 'issue', title: `AutoMod ${off.length === 1 ? 'rule is' : 'rules are'} off`,
      detail: `${off.join(' and ')} ${off.length === 1 ? 'is' : 'are'} not blocking messages.`,
      href: view('anti-spam'), linkLabel: 'Open Anti-spam',
    })
  }

  const missing = input.liveProviders.filter(provider => !provider.configured).map(provider => provider.name)
  if (missing.length) items.push({
    id: 'live-providers', status: 'needs-setup', title: 'Live alert providers not configured',
    detail: `${missing.join(', ')} ${missing.length === 1 ? 'needs' : 'need'} server configuration before alerts can be delivered.`,
    href: view('notifications'), linkLabel: 'Open Live alerts',
  })

  if (input.permissions.state !== 'ready') items.push({
    id: 'permissions', status: 'cant-check', title: 'Permissions can’t be checked',
    detail: input.permissions.state === 'unconfigured' ? 'The Discord bot connection is not configured.' : 'Discord did not return Prism’s roles. Verify Prism is installed in this server.',
    href: view('setup'), linkLabel: 'Open Setup & permissions',
  })
  else if (input.permissions.value.length) {
    const missingPermission = input.permissions.value.find(issue => issue.kind === 'missing-permission')
    items.push({
      id: 'permissions', status: 'issue',
      title: missingPermission ? 'Prism is missing required permissions' : `${input.permissions.value.length} permission ${input.permissions.value.length === 1 ? 'issue' : 'issues'}`,
      detail: missingPermission?.kind === 'missing-permission' ? `Missing: ${missingPermission.permissions.join(', ')}.` : 'Review role order and risky permissions.',
      href: view('setup'), linkLabel: 'Review permissions',
    })
  }
  return items
}
