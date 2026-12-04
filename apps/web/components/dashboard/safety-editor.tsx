'use client'

import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { roleIssueText, type RoleIssue } from '@/lib/safety/roles'
import { riskFactorLabels, type RiskFactor } from '@/lib/safety/risk'
import {
  logEventGroups, raidActions, safetyLimits, type JoinRoles, type RaidProtection, type SafetyModule, type SafetySettings, type ServerLogs,
} from '@/lib/safety/settings'

export type SafetyView = 'server-logs' | 'join-roles' | 'immunity' | 'raid'
type Role = { id: string; name: string; managed: boolean; assignIssue: RoleIssue | null }
type Channel = { id: string; name: string; type: number }
type Pair = { you: boolean; prism: boolean }
type Recent = { id: string; actorId: string | null; eventType: string; details: Record<string, unknown>; createdAt: string }
type Loaded = {
  settings: SafetySettings; databaseAvailable: boolean; roles: Role[]; channels: Channel[]; relayConfigured: boolean
  permissions: Record<'manageRoles' | 'manageGuild' | 'moderate' | 'kick' | 'ban', Pair>; lockdownUntil: string | null; recent: Recent[] | null
}

const endpoint = '/api/dashboard/safety'
const moduleFor: Record<SafetyView, SafetyModule> = { 'server-logs': 'serverLogs', 'join-roles': 'joinRoles', immunity: 'immunityRoles', raid: 'raidProtection' }
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

function Notice({ tone = 'muted', children }: { tone?: 'muted' | 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const styles = { muted: 'border-white/10 text-slate-300', error: 'border-rose-400/30 bg-rose-500/10 text-rose-100',
    ok: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100', warn: 'border-amber-400/30 bg-amber-500/10 text-amber-100' }
  return <p className={`rounded-lg border px-3 py-2 text-sm ${styles[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>
}

function RoleChecklist({ roles, selected, onChange, limit, disableIssue, legend }: {
  roles: Role[]; selected: string[]; onChange: (ids: string[]) => void; limit: number; disableIssue?: boolean; legend: string
}) {
  return <fieldset className="grid gap-2">
    <legend className="text-sm font-medium">{legend} <span className="muted font-normal">({selected.length}/{limit})</span></legend>
    <div className="max-h-64 overflow-y-auto rounded-[15px] border border-white/10 p-2">
      {roles.length === 0 && <p className="muted p-2 text-sm">No roles found in this server.</p>}
      {roles.map(role => {
        const checked = selected.includes(role.id)
        const blocked = disableIssue && role.assignIssue && !checked
        return <label key={role.id} className="flex min-h-11 items-start gap-3 rounded-md px-2 py-2 text-sm hover:bg-white/5">
          <input type="checkbox" className="mt-1 size-4 shrink-0" checked={checked} disabled={!!blocked || (!checked && selected.length >= limit)}
            onChange={event => onChange(event.target.checked ? [...selected, role.id] : selected.filter(id => id !== role.id))} />
          <span className="min-w-0 break-words">{role.name}
            {disableIssue && role.assignIssue && <span className="muted block text-xs">Unavailable: {roleIssueText[role.assignIssue]}</span>}
          </span>
        </label>
      })}
    </div>
  </fieldset>
}

function Toggle({ label, checked, onChange, hint }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: string }) {
  return <label className="flex min-h-11 items-start gap-3 text-sm">
    <input type="checkbox" className="mt-1 size-4 shrink-0" checked={checked} onChange={event => onChange(event.target.checked)} />
    <span>{label}{hint && <span className="muted block text-xs">{hint}</span>}</span>
  </label>
}

function NumberField({ label, value, onChange, range, suffix }: { label: string; value: number; onChange: (value: number) => void; range: readonly [number, number]; suffix?: string }) {
  return <label className="grid gap-1 text-sm font-medium">{label}
    <span className="flex items-center gap-2">
      <input type="number" inputMode="numeric" className="field min-h-11 w-32" min={range[0]} max={range[1]} value={value}
        onChange={event => onChange(Number(event.target.value))} required />
      {suffix && <span className="muted text-xs font-normal">{suffix}</span>}
    </span>
  </label>
}

function permissionLine(pair: Pair, label: string) {
  if (pair.you && pair.prism) return null
  return `${[!pair.you && 'your account', !pair.prism && 'Prism'].filter(Boolean).join(' and ')} need${pair.you || pair.prism ? 's' : ''} ${label}.`
}

function RecentList({ items, empty }: { items: Recent[]; empty: string }) {
  if (!items.length) return <p className="muted text-sm">{empty}</p>
  return <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
    {items.slice(0, 10).map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
      <span className="min-w-0 break-words">{describe(item)}</span>
      <time className="muted text-xs" dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
    </li>)}
  </ul>
}

function describe(item: Recent) {
  const d = item.details
  const target = typeof d.targetId === 'string' ? ` · member ${d.targetId}` : ''
  if (item.eventType.startsWith('serverlog.')) {
    const status = typeof d.status === 'number' ? d.status : 0
    return `${item.eventType.slice(10).replace('-', ' ')}${target} · ${status >= 200 && status < 300 ? 'posted' : `not posted (${status || 'no response'})`}`
  }
  if (item.eventType === 'raid.flagged') {
    const factors = Array.isArray(d.factors) ? d.factors.map(f => riskFactorLabels[f as RiskFactor] ?? String(f)).join(', ') : ''
    return `Flagged join${target} · score ${String(d.score)} · ${String(d.result)}${factors ? ' · ' + factors : ''}`
  }
  if (item.eventType === 'raid.lockdown') return `Invites paused (${d.source === 'auto' ? 'automatic' : 'dashboard'})`
  if (item.eventType === 'raid.lockdown_lifted') return 'Invite pause lifted from the dashboard'
  if (item.eventType === 'raid.lockdown_failed') return `Automatic lockdown failed (Discord ${String(d.status)})`
  if (item.eventType === 'autorole.failed') return `Auto role not given${target} · ${String(d.reason)}`
  return item.eventType
}

export function SafetyEditor({ guildId, view }: { guildId: string; view: SafetyView }) {
  const [data, setData] = useState<Loaded | null>(null)
  const [draft, setDraft] = useState<SafetySettings | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ tone: 'ok' | 'error' | 'warn'; text: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [lockMinutes, setLockMinutes] = useState(60)
  const [reload, setReload] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) })
      .then(async response => {
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(body?.error ?? 'Could not load these settings.')
        setData(body as Loaded)
        setDraft((body as Loaded).settings)
        setError('')
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not load these settings.') })
    return () => controller.abort()
  }, [guildId, reload])

  if (error) return <div className="space-y-3"><Notice tone="error">{error}</Notice>
    <button type="button" className="button min-h-11" onClick={() => { setError(''); setReload(value => value + 1) }}>Try again</button></div>
  if (!data || !draft) return <p className="muted text-sm" role="status">Loading settings from Discord…</p>

  const safetyModule = moduleFor[view]
  const update = <K extends SafetyModule>(key: K, value: Partial<SafetySettings[K]>) => {
    setResult(null)
    setDraft(current => current && { ...current, [key]: { ...current[key], ...value } })
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !draft) return
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({ guildId, changes: { module: safetyModule, settings: draft[safetyModule] } }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'Could not save these settings.')
      setData(current => current && { ...current, settings: { ...current.settings, [safetyModule]: body.settings } })
      setResult(body.notice ? { tone: 'warn', text: 'Saved. ' + body.notice } : { tone: 'ok', text: 'Saved.' })
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the save. Refresh before retrying.' })
    } finally {
      setBusy(false)
    }
  }

  async function lockdown(enabled: boolean) {
    if (busy) return
    if (enabled && !window.confirm(`Pause all invites to this server for ${lockMinutes} minutes?`)) return
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch(endpoint, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({ guildId, changes: { module: 'lockdown', enabled, minutes: lockMinutes } }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'Discord did not confirm the change.')
      setData(current => current && { ...current, lockdownUntil: body.lockdownUntil })
      setResult({ tone: 'ok', text: enabled ? 'Invites are paused.' : 'Invites are open again.' })
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the change. Refresh before retrying.' })
    } finally {
      setBusy(false)
    }
  }

  const recent = data.recent ?? []
  const textChannels = data.channels.filter(channel => channel.type === 0 || channel.type === 5)
  const setupNotes = [
    !data.relayConfigured && 'The Member Worker relay is not configured, so Discord events do not reach Prism yet. See the Member Worker setup guide.',
    !data.databaseAvailable && 'The settings database is unavailable. Changes cannot be saved right now.',
  ].filter(Boolean) as string[]

  const footer = <>
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !data.databaseAvailable}>{busy ? 'Saving…' : 'Save'}</button>
  </>

  return <div className="min-w-0 space-y-5">
    {setupNotes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}

    {view === 'server-logs' && (() => {
      const logs: ServerLogs = draft.serverLogs
      const labels = { messages: 'Message edits and deletions', members: 'Members joining and leaving', roles: 'Member role changes', channels: 'Channels created, renamed, moved, or deleted' }
      return <form onSubmit={save} className="grid max-w-2xl gap-4">
        <label className="grid gap-1 text-sm font-medium">Log channel
          <select className="field min-h-11 w-full" value={logs.channelId ?? ''} onChange={event => update('serverLogs', { channelId: event.target.value || null })}>
            <option value="">No log channel</option>
            {textChannels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
          </select>
          <span className="muted text-xs font-normal">Prism needs View Channel, Send Messages, and Embed Links here.</span>
        </label>
        <fieldset className="grid gap-1"><legend className="mb-1 text-sm font-medium">Events to log</legend>
          {logEventGroups.map(key => <Toggle key={key} label={labels[key]} checked={logs.events[key]}
            onChange={value => update('serverLogs', { events: { ...logs.events, [key]: value } })}
            hint={key === 'messages' ? 'Message text appears only when the worker has Message Content enabled. Prism never stores it.' : undefined} />)}
        </fieldset>
        <fieldset className="grid gap-2"><legend className="text-sm font-medium">Ignored channels <span className="muted font-normal">({logs.ignoredChannelIds.length}/{safetyLimits.ignoredChannels})</span></legend>
          <div className="max-h-56 overflow-y-auto rounded-[15px] border border-white/10 p-2">
            {data.channels.filter(channel => channel.type !== 2).map(channel => {
              const checked = logs.ignoredChannelIds.includes(channel.id)
              return <label key={channel.id} className="flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-white/5">
                <input type="checkbox" className="size-4" checked={checked} disabled={!checked && logs.ignoredChannelIds.length >= safetyLimits.ignoredChannels}
                  onChange={event => update('serverLogs', { ignoredChannelIds: event.target.checked ? [...logs.ignoredChannelIds, channel.id] : logs.ignoredChannelIds.filter(id => id !== channel.id) })} />
                <span className="min-w-0 break-words">{channel.type === 4 ? 'Category · ' : '#'}{channel.name}</span>
              </label>
            })}
          </div>
        </fieldset>
        <RoleChecklist legend="Ignored roles" roles={data.roles} selected={logs.ignoredRoleIds} limit={safetyLimits.ignoredRoles}
          onChange={ids => update('serverLogs', { ignoredRoleIds: ids })} />
        <NumberField label="Keep log records for" value={logs.retentionDays} range={safetyLimits.retentionDays} suffix="days (1–90)"
          onChange={value => update('serverLogs', { retentionDays: value })} />
        <p className="muted text-xs">Prism keeps only the event type, member ID, channel ID, and delivery status for the period above. Message text is posted to the log channel and never saved.</p>
        {footer}
        <h3 className="mt-2 text-base font-semibold">Recent log deliveries</h3>
        <RecentList items={recent.filter(item => item.eventType.startsWith('serverlog.'))} empty="No log events have been delivered yet." />
      </form>
    })()}

    {view === 'join-roles' && (() => {
      const roles: JoinRoles = draft.joinRoles
      const missing = permissionLine(data.permissions.manageRoles, 'Manage Roles')
      return <form onSubmit={save} className="grid max-w-2xl gap-4">
        {missing && <Notice tone="warn">{missing[0]!.toUpperCase() + missing.slice(1)}</Notice>}
        <Toggle label="Give roles when a member joins" checked={roles.enabled} onChange={value => update('joinRoles', { enabled: value })} />
        <RoleChecklist legend="Roles to give" roles={data.roles} selected={roles.roleIds} limit={safetyLimits.joinRoles} disableIssue
          onChange={ids => update('joinRoles', { roleIds: ids })} />
        <NumberField label="Delay" value={roles.delayMinutes} range={safetyLimits.delayMinutes} suffix="minutes (0 gives roles immediately, up to 60)"
          onChange={value => update('joinRoles', { delayMinutes: value })} />
        <Toggle label="Also give roles to bots" checked={roles.includeBots} onChange={value => update('joinRoles', { includeBots: value })} />
        <Toggle label="Hold roles for joins flagged by raid protection" checked={roles.holdFlagged} onChange={value => update('joinRoles', { holdFlagged: value })}
          hint="Use this with a member role to keep high-risk accounts unverified until a moderator reviews them." />
        <p className="muted text-xs">Prism checks its role position and permissions before every assignment. Delayed roles are held by the Member Worker and are lost if it restarts before the delay ends.</p>
        {footer}
        <h3 className="mt-2 text-base font-semibold">Recent problems</h3>
        <RecentList items={recent.filter(item => item.eventType === 'autorole.failed')} empty="No failed role assignments recorded." />
      </form>
    })()}

    {view === 'immunity' && <form onSubmit={save} className="grid max-w-2xl gap-4">
      <p className="text-sm">Members with these roles cannot be warned, kicked, banned, or timed out from the dashboard, are skipped by raid protection, and are exempt from Prism’s AutoMod rules.</p>
      <RoleChecklist legend="Protected roles" roles={data.roles} selected={draft.immunityRoles.roleIds} limit={safetyLimits.immunityRoles}
        onChange={ids => update('immunityRoles', { roleIds: ids })} />
      {footer}
    </form>}

    {view === 'raid' && (() => {
      const raid: RaidProtection = draft.raidProtection
      const actionPermission = raid.action === 'log' ? null : permissionLine(data.permissions[raid.action === 'timeout' ? 'moderate' : raid.action], `permission to ${raid.action} members`)
      return <div className="grid max-w-2xl gap-6">
        <section className="grid gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="lockdown-title">
          <h3 id="lockdown-title" className="text-base font-semibold">Emergency lockdown</h3>
          <p className="text-sm">{data.lockdownUntil ? `Invites are paused until ${dateFormat.format(new Date(data.lockdownUntil))}.` : 'Invites are open.'}</p>
          <p className="muted text-xs">Uses Discord’s own invite pause. Existing members are not affected. Discord allows up to 24 hours.</p>
          {permissionLine(data.permissions.manageGuild, 'Manage Server') && <Notice tone="warn">{permissionLine(data.permissions.manageGuild, 'Manage Server')}</Notice>}
          <div className="flex flex-wrap items-end gap-3">
            {!data.lockdownUntil && <NumberField label="Duration" value={lockMinutes} range={safetyLimits.lockdownMinutes} suffix="minutes" onChange={setLockMinutes} />}
            {data.lockdownUntil
              ? <button type="button" className="button min-h-11" disabled={busy} onClick={() => lockdown(false)}>Lift lockdown</button>
              : <button type="button" className="button min-h-11 border-rose-400/40" disabled={busy} onClick={() => lockdown(true)}>Pause invites</button>}
          </div>
        </section>
        <form onSubmit={save} className="grid gap-4">
          <Toggle label="Score new members and act on high-risk joins" checked={raid.enabled} onChange={value => update('raidProtection', { enabled: value })}
            hint="Signals: account age, default avatar, and join bursts recorded by the Member Worker." />
          <NumberField label="Flag joins with a risk score of at least" value={raid.threshold} range={safetyLimits.threshold} suffix="out of 100"
            onChange={value => update('raidProtection', { threshold: value })} />
          <NumberField label="Minimum account age" value={raid.minAccountAgeDays} range={safetyLimits.minAccountAgeDays} suffix="days (0 turns the age check off)"
            onChange={value => update('raidProtection', { minAccountAgeDays: value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField label="Join burst: joins" value={raid.burstJoins} range={safetyLimits.burstJoins} onChange={value => update('raidProtection', { burstJoins: value })} />
            <NumberField label="within" value={raid.burstSeconds} range={safetyLimits.burstSeconds} suffix="seconds" onChange={value => update('raidProtection', { burstSeconds: value })} />
          </div>
          <label className="grid gap-1 text-sm font-medium">Action for flagged joins
            <select className="field min-h-11 w-full" value={raid.action} onChange={event => update('raidProtection', { action: event.target.value as RaidProtection['action'] })}>
              {raidActions.map(action => <option key={action} value={action}>{{ log: 'Record only', timeout: 'Time out', kick: 'Kick', ban: 'Ban' }[action]}</option>)}
            </select>
          </label>
          {actionPermission && <Notice tone="warn">{actionPermission[0]!.toUpperCase() + actionPermission.slice(1)}</Notice>}
          {raid.action === 'timeout' && <NumberField label="Timeout length" value={raid.timeoutMinutes} range={safetyLimits.timeoutMinutes} suffix="minutes"
            onChange={value => update('raidProtection', { timeoutMinutes: value })} />}
          <Toggle label="Pause invites automatically during a join burst" checked={raid.autoLockdown} onChange={value => update('raidProtection', { autoLockdown: value })} />
          {raid.autoLockdown && <NumberField label="Automatic lockdown length" value={raid.lockdownMinutes} range={safetyLimits.lockdownMinutes} suffix="minutes"
            onChange={value => update('raidProtection', { lockdownMinutes: value })} />}
          {footer}
        </form>
        <section className="grid gap-2"><h3 className="text-base font-semibold">Recent raid activity</h3>
          <RecentList items={recent.filter(item => item.eventType.startsWith('raid.'))} empty="No flagged joins or lockdowns recorded." />
        </section>
      </div>
    })()}
  </div>
}
