'use client'

import { discordIdHint } from './form-kit'
import { useEffect, useState, type FormEvent } from 'react'
import { caseLabels, caseTypes, type CaseType } from '@/lib/safety/cases'
import { escalationActions, safetyLimits, type WarnEscalation } from '@/lib/safety/settings'

type CaseRow = { id: string; actorId: string | null; eventType: string; details: Record<string, unknown>; createdAt: string }
type Filters = { member: string; moderator: string; type: string; page: number }
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
const idPattern = /^[1-9][0-9]{16,19}$/

export function CasesPanel({ guildId }: { guildId: string }) {
  const [filters, setFilters] = useState<Filters>({ member: '', moderator: '', type: '', page: 1 })
  const [data, setData] = useState<{ cases: CaseRow[]; total: number; pageSize: number; commands: boolean | null; escalation: WarnEscalation | null; canChangeCommands: boolean } | null>(null)
  const [commandBusy, setCommandBusy] = useState(false)
  const [commandResult, setCommandResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [error, setError] = useState('')
  const [reload, setReload] = useState(0)
  const [warnBusy, setWarnBusy] = useState(false)
  const [warnResult, setWarnResult] = useState<{ ok: boolean; text: string } | null>(null)
  const [rule, setRule] = useState<WarnEscalation | null>(null)
  const [ruleBusy, setRuleBusy] = useState(false)
  const [ruleResult, setRuleResult] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    const query = new URLSearchParams({ guildId, page: String(filters.page) })
    if (filters.member) query.set('member', filters.member)
    if (filters.moderator) query.set('moderator', filters.moderator)
    if (filters.type) query.set('type', filters.type)
    fetch('/api/dashboard/cases?' + query, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)]) })
      .then(async response => {
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(body?.error ?? 'Could not load cases.')
        setData(body)
        setRule(current => current ?? body.escalation)
        setError('')
      })
      .catch(cause => { if (!controller.signal.aborted) setError(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not load cases.') })
    return () => controller.abort()
  }, [guildId, filters, reload])

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const member = String(form.get('member') ?? '').trim()
    const moderator = String(form.get('moderator') ?? '').trim()
    if ((member && !idPattern.test(member)) || (moderator && !idPattern.test(moderator))) {
      setError('Member and moderator filters must be Discord user IDs.')
      return
    }
    setFilters({ member, moderator, type: String(form.get('type') ?? ''), page: 1 })
  }

  async function warn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (warnBusy) return
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    const userId = String(form.get('userId') ?? '').trim()
    const reason = String(form.get('reason') ?? '').trim()
    if (!idPattern.test(userId) || !reason) { setWarnResult({ ok: false, text: 'Enter a Discord member ID and a reason.' }); return }
    if (!window.confirm(`Record a warning for member ${userId}?`)) return
    setWarnBusy(true)
    setWarnResult(null)
    try {
      const response = await fetch('/api/dashboard/cases', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ guildId, changes: { userId, reason, notify: form.get('notify') === 'on' } }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'The warning was not recorded.')
      const escalation = body.escalation as { action: string; warnings: number; applied: boolean; problem: string | null } | null
      const punished = escalation ? (escalation.applied ? ` ${escalation.warnings} warnings reached, so Prism applied the automatic ${escalation.action}.`
        : ` ${escalation.warnings} warnings reached, but the automatic ${escalation.action} failed: ${escalation.problem}`) : ''
      setWarnResult({ ok: !escalation || escalation.applied, text: (body.notified === false ? 'Warning recorded. Discord did not deliver the DM, which can happen when the member limits DMs.' : 'Warning recorded.') + punished })
      formElement.reset()
      setReload(value => value + 1)
    } catch (cause) {
      setWarnResult({ ok: false, text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the warning. Check the case list before retrying.' })
    } finally {
      setWarnBusy(false)
    }
  }

  async function toggleCommands(enabled: boolean) {
    setCommandBusy(true)
    setCommandResult(null)
    try {
      const response = await fetch('/api/dashboard/cases', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(20_000),
        body: JSON.stringify({ guildId, changes: { module: 'modCommands', settings: { enabled } } }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'The setting was not saved.')
      setData(current => current && { ...current, commands: enabled })
      setCommandResult(body.notice ? { ok: false, text: body.notice }
        : { ok: true, text: enabled ? 'Saved. /timeout, /kick, /ban, /warn and /warnings are registered in this server.' : 'Saved. The moderation commands were removed from this server.' })
    } catch (cause) {
      setCommandResult({ ok: false, text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the change. Refresh before retrying.' })
    } finally {
      setCommandBusy(false)
    }
  }

  async function saveRule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!rule || ruleBusy) return
    setRuleBusy(true)
    setRuleResult(null)
    try {
      const response = await fetch('/api/dashboard/safety', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
        body: JSON.stringify({ guildId, changes: { module: 'warnEscalation', settings: rule } }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'The setting was not saved.')
      setRuleResult({ ok: true, text: rule.enabled ? `Saved. Reaching ${rule.warnings} warnings within ${rule.windowDays} days applies a ${rule.action}.` : 'Saved. Automatic punishment is off.' })
    } catch (cause) {
      setRuleResult({ ok: false, text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the change. Refresh before retrying.' })
    } finally {
      setRuleBusy(false)
    }
  }

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1
  return <div className="min-w-0 space-y-6">
    {data && data.commands !== null && <section className="grid max-w-xl gap-2 rounded-xl border border-white/10 p-4" aria-labelledby="mod-commands-title">
      <h3 id="mod-commands-title" className="text-base font-semibold">Moderation slash commands</h3>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" className="size-4" checked={data.commands} disabled={commandBusy || !data.canChangeCommands}
          onChange={event => void toggleCommands(event.target.checked)} />
        Use /timeout, /kick, /ban, /warn and /warnings in Discord
      </label>
      <p className="muted text-xs leading-relaxed">Discord shows each command only to members with Timeout, Kick or Ban Members (/warn and /warnings need Timeout Members). Prism runs the same checks as this page: the moderator and Prism must both outrank the member, protected roles are skipped, and every action is recorded below with its reason.{data.canChangeCommands ? '' : ' Only members with Manage Server can change this.'}</p>
      {commandResult && <p role={commandResult.ok ? 'status' : 'alert'} className={'text-sm ' + (commandResult.ok ? 'text-emerald-200' : 'text-amber-100')}>{commandResult.text}</p>}
    </section>}
    {rule && data && <form onSubmit={saveRule} className="grid max-w-xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="escalation-title">
      <h3 id="escalation-title" className="text-base font-semibold">Automatic punishment</h3>
      <fieldset className="grid gap-3" disabled={ruleBusy || !data.canChangeCommands}>
        <label className="flex min-h-11 items-center gap-3 text-sm">
          <input type="checkbox" className="size-4" checked={rule.enabled} onChange={event => setRule({ ...rule, enabled: event.target.checked })} />
          Punish members automatically when warnings add up
        </label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium">Warnings
            <input type="number" className="field min-h-11 w-full" min={safetyLimits.warnings[0]} max={safetyLimits.warnings[1]} required value={rule.warnings}
              onChange={event => setRule({ ...rule, warnings: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Within (days)
            <input type="number" className="field min-h-11 w-full" min={safetyLimits.windowDays[0]} max={safetyLimits.windowDays[1]} required value={rule.windowDays}
              onChange={event => setRule({ ...rule, windowDays: Number(event.target.value) })} />
          </label>
          <label className="grid gap-1 text-sm font-medium">Action
            <select className="field min-h-11 w-full" value={rule.action} onChange={event => setRule({ ...rule, action: event.target.value as WarnEscalation['action'] })}>
              {escalationActions.map(action => <option key={action} value={action}>{action === 'timeout' ? 'Timeout' : action === 'kick' ? 'Kick' : 'Ban'}</option>)}
            </select>
          </label>
        </div>
        {rule.action === 'timeout' && <label className="grid gap-1 text-sm font-medium">Timeout length (minutes)
          <input type="number" className="field min-h-11 w-full sm:w-48" min={safetyLimits.timeoutMinutes[0]} max={safetyLimits.timeoutMinutes[1]} required value={rule.timeoutMinutes}
            onChange={event => setRule({ ...rule, timeoutMinutes: Number(event.target.value) })} />
        </label>}
        <p className="muted text-xs leading-relaxed">Runs once, on the warning that reaches the count, from this page or /warn. Prism acts with the warning moderator’s own permissions and role position, skips protected roles, and records the punishment as a case.{data.canChangeCommands ? '' : ' Only members with Manage Server can change this.'}</p>
        <button type="submit" className="button min-h-11 w-fit">{ruleBusy ? 'Saving…' : 'Save automatic punishment'}</button>
      </fieldset>
      {ruleResult && <p role={ruleResult.ok ? 'status' : 'alert'} className={'text-sm ' + (ruleResult.ok ? 'text-emerald-200' : 'text-amber-100')}>{ruleResult.text}</p>}
    </form>}
    <form onSubmit={warn} className="grid max-w-xl gap-3 rounded-xl border border-white/10 p-4">
      <h3 className="text-base font-semibold">Warn a member</h3>
      <fieldset className="grid gap-3" disabled={warnBusy}>
        <label className="grid gap-1 text-sm font-medium">Discord member ID
          <input name="userId" className="field min-h-11 w-full" inputMode="numeric" pattern="[0-9]{17,20}" maxLength={20} required placeholder="e.g. 1100000000000000000" />
              <span className="muted text-xs font-normal leading-relaxed">{discordIdHint}</span>
        </label>
        <label className="grid gap-1 text-sm font-medium">Reason
          <textarea name="reason" className="field min-h-20 w-full" maxLength={300} required placeholder="e.g. Spamming invite links in #general after a reminder" />
              <span className="muted text-xs font-normal leading-relaxed">The member can see this in their DM, if DMs are on.</span>
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="notify" className="size-4" defaultChecked /> Send the member a DM with the reason</label>
        <button type="submit" className="button button-primary min-h-11 w-fit">{warnBusy ? 'Recording…' : 'Record warning'}</button>
      </fieldset>
      {warnResult && <p className={`text-sm ${warnResult.ok ? 'text-emerald-200' : 'text-rose-200'}`} role={warnResult.ok ? 'status' : 'alert'}>{warnResult.text}</p>}
    </form>

    <section className="space-y-3" aria-labelledby="case-history">
      <h3 id="case-history" className="text-base font-semibold">Case history</h3>
      <form onSubmit={applyFilters} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto_auto] sm:items-end">
        <label className="grid gap-1 text-sm font-medium">Member ID<input name="member" defaultValue={filters.member} className="field min-h-11 w-full" inputMode="numeric" maxLength={20} placeholder="Any member" /></label>
        <label className="grid gap-1 text-sm font-medium">Moderator ID<input name="moderator" defaultValue={filters.moderator} className="field min-h-11 w-full" inputMode="numeric" maxLength={20} placeholder="Any moderator" /></label>
        <label className="grid gap-1 text-sm font-medium">Type
          <select name="type" defaultValue={filters.type} className="field min-h-11 w-full">
            <option value="">All types</option>
            {caseTypes.map(type => <option key={type} value={type}>{caseLabels[type]}</option>)}
          </select>
        </label>
        <button type="submit" className="button min-h-11">Filter</button>
      </form>
      {error && <p className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-sm text-rose-100" role="alert">{error}</p>}
      {!data && !error && <p className="muted text-sm" role="status">Loading cases…</p>}
      {data && (data.cases.length === 0 ? <p className="muted text-sm">No cases match these filters.</p> : <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
        {data.cases.map(row => {
          const type = row.eventType.replace('moderation.', '') as CaseType
          const d = row.details
          return <li key={row.id} className="grid gap-1 px-3 py-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-semibold">#{row.id} · {caseLabels[type] ?? type}{typeof d.minutes === 'number' ? ` · ${d.minutes} min` : ''}</span>
              <time className="muted text-xs" dateTime={row.createdAt}>{dateFormat.format(new Date(row.createdAt))}</time>
            </div>
            <span className="muted break-words text-xs">Member {String(d.targetId ?? 'unknown')} · Moderator {row.actorId ?? 'Prism'}</span>
            {typeof d.reason === 'string' && <p className="break-words">{d.reason}</p>}
            {typeof d.targetId === 'string' && filters.member !== d.targetId && <button type="button" className="w-fit text-xs text-indigo-200 underline"
              onClick={() => setFilters({ member: d.targetId as string, moderator: '', type: '', page: 1 })}>Show this member’s history</button>}
          </li>
        })}
      </ul>)}
      {data && data.total > data.pageSize && <nav className="flex items-center justify-between gap-3" aria-label="Case pages">
        <button type="button" className="button min-h-11" disabled={filters.page <= 1} onClick={() => setFilters(f => ({ ...f, page: f.page - 1 }))}>Previous</button>
        <span className="muted text-sm">Page {filters.page} of {pages} · {data.total} cases</span>
        <button type="button" className="button min-h-11" disabled={filters.page >= pages} onClick={() => setFilters(f => ({ ...f, page: f.page + 1 }))}>Next</button>
      </nav>}
    </section>
  </div>
}
