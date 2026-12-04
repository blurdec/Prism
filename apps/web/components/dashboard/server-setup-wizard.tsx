'use client'

import { Check, ChevronLeft, ChevronRight, CircleSlash, Folder, Hash, Loader2, LockKeyhole, Megaphone, MessagesSquare, Pencil, Plus, RefreshCw, RotateCcw, Shield, Smartphone, Tag, Volume2, X } from 'lucide-react'
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react'
import { buildPlan, defaultOptions, emptySnapshot, templates, type Plan, type PlanItem, type SetupOptions } from '@/lib/server-setup/plan'
import { checkName, normalizeName, separators, sidebarWarningLength, styles, type Locale, type Tier } from '@/lib/server-setup/names'
import type { Run, RunItem } from '@/lib/server-setup/database'
import { LoadState, Notice, errorText, send, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/server-setup'
type Permissions = { manageChannels: boolean; manageRoles: boolean; community: boolean; channelCount: number; roleCount: number }
type Loaded = { permissions: Permissions; run: Run | null; changedNames: string[] }
type BatchResponse = { run: Run; result: { status: Run['status']; retryAfter: number | null; message: string | null }; changedNames: string[] }
const steps = ['Template', 'Style', 'Preview', 'Check', 'Confirm', 'Progress'] as const

const kindIcon = { category: Folder, text: Hash, voice: Volume2, announcement: Megaphone, forum: MessagesSquare, role: Tag }
const statusTone: Record<string, string> = {
  create: 'border-cyan-300/30 bg-cyan-300/10 text-cyan-100', reuse: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-100',
  similar: 'border-amber-300/30 bg-amber-300/10 text-amber-100', duplicate: 'border-amber-300/30 bg-amber-300/10 text-amber-100',
  blocked: 'border-rose-300/30 bg-rose-300/10 text-rose-100', skip: 'border-white/15 bg-white/5 text-slate-300',
}
const statusLabel: Record<string, string> = { create: 'Will create', reuse: 'Use existing', similar: 'Similar name', duplicate: 'Duplicate name', blocked: 'Needs permission', skip: 'Skip' }
const blockText: Record<string, string> = {
  manage_channels: 'You and Prism need Manage Channels.', manage_roles: 'You and Prism need Manage Roles, and Prism needs a role of its own.',
  read_only_permissions: 'Read-only channels need Manage Roles, View Channel, Send Messages and Send Messages in Threads.',
  role_permissions: 'You and Prism must both hold every permission this role grants.', parent_unavailable: 'Its category is skipped or blocked.',
  decision_invalid: 'The chosen existing item is no longer available.',
}
const noteText: Record<string, string> = {
  announcement_as_text: 'Created as a read-only text channel: Announcement channels need a Community server.',
  forum_as_text: 'Created as a text channel: Forum channels need a Community server here.',
  existing_unchanged: 'The existing item is used as it is. Prism does not rename, move or change it.',
  live_alerts: 'Choose this channel later in Live alerts.', name_fallback: 'The styled name broke a rule, so the plain name is used.',
}
const warningText: Record<string, string> = {
  sidebar_truncation: `Longer than about ${sidebarWarningLength} characters; the sidebar may cut it off.`,
  outside_whitelist: 'Contains characters outside the selected whitelist. They may show as empty boxes.',
  rare_glyph: 'Uses a decorative character that some devices show as an empty box.',
}
const runStatusText: Record<RunItem['status'], string> = { pending: 'Waiting', in_progress: 'Checking', done: 'Done', failed: 'Failed', skipped: 'Skipped' }

function sortForDisplay(items: PlanItem[]) {
  const roles = items.filter(item => item.kind === 'role').reverse()
  const rest = items.filter(item => item.kind !== 'role')
  return { roles, rest }
}

export function ServerSetupWizard({ guildId }: { guildId: string }) {
  const id = useId()
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const [step, setStep] = useState(0)
  const [options, setOptions] = useState<SetupOptions>(() => defaultOptions('en'))
  const [serverPlan, setServerPlan] = useState<Plan | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [run, setRun] = useState<Run | null>(null)
  const [changed, setChanged] = useState<string[]>([])
  const [waitUntil, setWaitUntil] = useState(0)
  const [clock, setClock] = useState(0)
  const loop = useRef(false)

  const preview = useMemo(() => buildPlan(options, emptySnapshot), [options])
  const activeRun = run ?? (data?.run && (data.run.status === 'running' || data.run.status === 'stopped') ? data.run : null)

  useEffect(() => {
    if (data?.run && (data.run.status === 'running' || data.run.status === 'stopped') && !run) {
      setRun(data.run)
      setChanged(data.changedNames)
      setStep(5)
    }
  }, [data, run])

  const update = (patch: Partial<SetupOptions>) => {
    setOptions(current => ({ ...current, ...patch }))
    setServerPlan(null)
    setConfirmed(false)
    setResult(null)
  }

  async function check(next = options) {
    setBusy(true)
    setResult(null)
    try {
      const body = await send<{ plan: Plan; permissions: Permissions }>(endpoint, 'POST', guildId, { action: 'plan', options: next })
      setServerPlan(body.plan)
      if (data) setData({ ...data, permissions: body.permissions })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not check the server.') })
    } finally {
      setBusy(false)
    }
  }

  const step6 = useCallback(async (action: 'continue' | 'cancel', runId: string) => {
    const body = await send<BatchResponse & { run: Run }>(endpoint, 'POST', guildId, { action, runId })
    setRun(body.run)
    if (body.changedNames) setChanged(body.changedNames)
    return body
  }, [guildId])

  // Keeps calling "continue" while the run is running, waiting whenever Discord asks Prism to slow down.
  const drive = useCallback(async (runId: string, first?: BatchResponse) => {
    if (loop.current) return
    loop.current = true
    try {
      let response = first
      for (let round = 0; round < 60; round++) {
        if (response) {
          if (response.result.status !== 'running') {
            setResult(response.result.status === 'completed' ? { tone: 'ok', text: 'Setup finished. Check the report below.' }
              : response.result.status === 'stopped' ? { tone: 'warn', text: response.result.message ?? 'The run stopped. Continue or cancel the rest.' } : null)
            return
          }
          const wait = (response.result.retryAfter ?? 0) * 1_000
          if (wait) {
            setWaitUntil(Date.now() + wait)
            setResult({ tone: 'warn', text: `${response.result.message ?? 'Discord asked Prism to slow down.'} Continuing in ${Math.ceil(wait / 1000)} s.` })
            await new Promise(resolve => setTimeout(resolve, wait))
            setWaitUntil(0)
          }
        }
        response = await step6('continue', runId)
      }
      setResult({ tone: 'warn', text: 'Paused after many rounds. Select Continue to resume.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not continue. Your progress is saved; select Continue to resume.') })
    } finally {
      loop.current = false
      setBusy(false)
    }
  }, [step6])

  useEffect(() => {
    if (!waitUntil) return
    const timer = setInterval(() => setClock(Date.now()), 500)
    return () => clearInterval(timer)
  }, [waitUntil])

  async function start() {
    if (!serverPlan) return
    setBusy(true)
    setResult(null)
    try {
      const body = await send<BatchResponse>(endpoint, 'POST', guildId, { action: 'start', options, fingerprint: serverPlan.fingerprint, confirm: true })
      setRun(body.run)
      setChanged(body.changedNames ?? [])
      setStep(5)
      await drive(body.run.id, body)
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not start the setup.') })
      setBusy(false)
      void check()
    }
  }

  async function cancel() {
    if (!activeRun) return
    setBusy(true)
    try {
      await step6('cancel', activeRun.id)
      setResult({ tone: 'ok', text: 'The remaining items were cancelled. Everything already created stays in Discord.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not cancel the run.') })
    } finally {
      setBusy(false)
    }
  }

  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const plan = serverPlan ?? preview
  const style = styles.find(item => item.id === options.styleId) ?? styles[0]!
  const separatorChoices: string[] = options.tier === 'extended' ? [...separators.safe, ...separators.extended] : separators.safe
  const { roles, rest } = sortForDisplay(plan.items)
  const extendedWarning = options.tier === 'extended' || plan.items.some(item => item.warnings.includes('outside_whitelist') || item.warnings.includes('rare_glyph'))
  const canNext = step === 3 ? !!serverPlan?.canApply : true

  const nameEditor = (item: PlanItem) => {
    const value = options.overrides[item.key] ?? item.name
    const check = checkName(normalizeName(value, item.kind), { tier: options.tier, blanks: options.blanks })
    return <div className="mt-2 grid gap-2">
      <label className="grid gap-1 text-xs font-medium">Name for Discord
        <input className="field min-h-11 w-full" maxLength={100} value={value} autoFocus
          onChange={event => update({ overrides: { ...options.overrides, [item.key]: event.target.value } })} />
      </label>
      <p className="muted text-xs">Discord will show: <span className="text-slate-100">{normalizeName(value, item.kind) || '—'}</span> · {normalizeName(value, item.kind).length}/100</p>
      {check.issues.length > 0 && <p className="text-xs text-rose-200">This name breaks a rule ({check.issues.join(', ').replaceAll('_', ' ')}), so the plain name will be used.</p>}
      {check.warnings.filter(warning => warning !== 'sidebar_truncation').map(warning => <p key={warning} className="text-xs text-amber-200">{warningText[warning]}</p>)}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button min-h-11" onClick={() => setEditing(null)}><Check size={16} aria-hidden /> Done</button>
        {options.overrides[item.key] !== undefined && <button type="button" className="button min-h-11" onClick={() => {
          const rest = { ...options.overrides }
          delete rest[item.key]
          update({ overrides: rest })
        }}><RotateCcw size={16} aria-hidden /> Use the style name</button>}
      </div>
    </div>
  }

  const row = (item: PlanItem, mode: 'preview' | 'check') => {
    const Icon = kindIcon[item.kind]
    const nested = !!item.parentKey
    const status = item.action === 'skip' ? 'skip' : item.blocked.length ? 'blocked' : item.status
    const decisionValue = options.decisions[item.key] ?? ''
    const showDecision = mode === 'check' && (item.status === 'similar' || item.status === 'duplicate' || item.blocked.length > 0 || item.action === 'skip')
    return <li key={item.key} className={`rounded-lg px-2 py-2 ${nested ? 'ml-3 sm:ml-6' : 'bg-white/5'}`}>
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Icon size={15} aria-hidden className="shrink-0 text-indigo-300" />
        <span className={`min-w-0 flex-1 break-words text-sm ${item.kind === 'category' ? 'font-semibold tracking-wide' : ''}`}>{item.name}</span>
        {item.name.length > sidebarWarningLength && <span className="text-xs text-amber-200" title={warningText.sidebar_truncation}>{item.name.length} chars</span>}
        {item.readOnly && <span className="inline-flex items-center gap-1 text-xs text-slate-300"><LockKeyhole size={12} aria-hidden /> Read-only</span>}
        {mode === 'check' && <span className={`rounded-full border px-2 py-0.5 text-xs ${statusTone[status]}`}>{statusLabel[status]}</span>}
        {mode === 'preview' && <button type="button" className="button min-h-11 px-3" aria-label={'Edit ' + item.name} onClick={() => setEditing(editing === item.key ? null : item.key)}>
          {editing === item.key ? <X size={15} aria-hidden /> : <Pencil size={15} aria-hidden />}
        </button>}
      </div>
      {mode === 'preview' && editing === item.key && nameEditor(item)}
      {(item.fallback || item.warnings.includes('outside_whitelist')) && mode === 'preview' && editing !== item.key &&
        <p className="mt-1 text-xs text-amber-200">{item.fallback ? noteText.name_fallback : warningText.outside_whitelist}</p>}
      {mode === 'check' && <div className="mt-1 grid gap-1 text-xs">
        {item.blocked.map(reason => <p key={reason} className="text-rose-200">{blockText[reason]}</p>)}
        {item.notes.filter(note => note !== 'name_fallback' || item.fallback).map(note => <p key={note} className="muted">{noteText[note]}</p>)}
        {item.status === 'reuse' && item.action === 'reuse' && <p className="muted">Matches “{item.candidates.find(candidate => candidate.id === item.existingId)?.name ?? item.name}”.</p>}
      </div>}
      {showDecision && <label className="mt-2 grid gap-1 text-xs font-medium">
        {item.needsDecision ? 'Choose what to do (required)' : 'What to do'}
        <select className="field min-h-11 w-full" value={decisionValue} onChange={event => {
          const decisions = { ...options.decisions }
          if (event.target.value) decisions[item.key] = event.target.value
          else delete decisions[item.key]
          const next = { ...options, decisions }
          setOptions(next)
          void check(next)
        }}>
          <option value="">{item.needsDecision ? 'Choose…' : 'Default'}</option>
          {item.candidates.map(candidate => <option key={candidate.id} value={'reuse:' + candidate.id}>Use existing “{candidate.name}”</option>)}
          {item.status !== 'reuse' && <option value="create">Create a new one</option>}
          <option value="skip">Skip this item</option>
        </select>
      </label>}
    </li>
  }

  const tree = (mode: 'preview' | 'check') => <>
    <h3 className="text-sm font-semibold">Roles</h3>
    <ul className="grid gap-1">{roles.map(item => row(item, mode))}</ul>
    <h3 className="mt-3 text-sm font-semibold">Categories and channels</h3>
    <ul className="grid gap-1">{rest.map(item => row(item, mode))}</ul>
  </>

  const runView = (current: Run) => {
    const done = current.items.filter(item => item.status === 'done').length
    const total = current.items.filter(item => item.status !== 'skipped' || item.action !== 'skip').length
    const renamed = current.items.filter(item => changed.includes(item.key))
    const remaining = waitUntil ? Math.max(0, Math.ceil((waitUntil - clock) / 1000)) : 0
    return <div className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm">Run <span className="font-mono text-xs">{current.id.slice(0, 8)}</span> · {done} of {total} done · <span className="capitalize">{current.status}</span></p>
        {remaining > 0 && <span className="text-xs text-amber-200">Waiting {remaining} s for Discord</span>}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
        <div className="h-full bg-gradient-to-r from-rose-400 via-amber-300 via-emerald-300 via-sky-400 to-violet-400" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
      </div>
      {renamed.length > 0 && <Notice tone="warn">Discord saved {renamed.length} name{renamed.length === 1 ? '' : 's'} differently from the preview. Prism now uses the names Discord returned (listed below).</Notice>}
      <ul className="grid max-h-[28rem] gap-1 overflow-y-auto rounded-[15px] border border-white/10 p-2">
        {current.items.map(item => {
          const Icon = kindIcon[item.kind as keyof typeof kindIcon] ?? Hash
          const tone = item.status === 'done' ? 'text-emerald-200' : item.status === 'failed' ? 'text-rose-200' : item.status === 'skipped' ? 'text-slate-400' : 'text-amber-200'
          return <li key={item.key} className={`rounded-md px-2 py-1.5 text-sm ${item.parentKey ? 'ml-3 sm:ml-6' : ''}`}>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <Icon size={14} aria-hidden className="shrink-0 text-indigo-300" />
              <span className="min-w-0 flex-1 break-words">{item.actualName ?? item.plannedName}</span>
              <span className={`text-xs ${tone}`}>{item.action === 'reuse' && item.status === 'done' ? 'Existing' : runStatusText[item.status]}</span>
            </div>
            {item.actualName && item.actualName !== item.plannedName && <p className="text-xs text-amber-200">Preview: {item.plannedName} → Discord: {item.actualName}</p>}
            {item.error && <p className={`text-xs ${item.status === 'failed' ? 'text-rose-200' : 'muted'}`}>{item.error}</p>}
          </li>
        })}
      </ul>
      {(current.status === 'stopped' || current.status === 'running') && <div className="flex flex-wrap gap-2">
        <button type="button" className="button button-primary min-h-11" disabled={busy} onClick={() => { setBusy(true); setResult(null); void drive(current.id) }}>
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />} Continue
        </button>
        <button type="button" className="button min-h-11" disabled={busy} onClick={() => void cancel()}><CircleSlash size={16} aria-hidden /> Cancel the rest</button>
      </div>}
      {(current.status === 'completed' || current.status === 'cancelled') && <button type="button" className="button min-h-11 w-fit" onClick={() => {
        setRun(null); setServerPlan(null); setConfirmed(false); setStep(0); setResult(null); setData({ ...data, run: current }); setReload(value => value + 1)
      }}>Start another setup</button>}
      <p className="muted text-xs">Prism never deletes or renames existing channels or roles. Cancelling keeps everything already created.</p>
    </div>
  }

  return <div className="grid gap-4">
    <Notice tone="warn">Beta · Needs setup. Server setup has passed automated tests but has not yet been verified in a live test server. Review every name before you confirm.</Notice>
    <ol className="flex flex-wrap gap-1.5 text-xs" aria-label="Setup steps">
      {steps.map((label, index) => <li key={label}>
        <button type="button" disabled={index > step || !!activeRun || (index === 5 && !activeRun)}
          className={`min-h-9 rounded-full border px-3 ${index === step ? 'border-indigo-300/50 bg-indigo-400/15 text-white' : 'border-white/10 text-slate-300'} disabled:opacity-50`}
          aria-current={index === step ? 'step' : undefined} onClick={() => setStep(index)}>{index + 1}. {label}</button>
      </li>)}
    </ol>

    {activeRun && step !== 5 && <Notice tone="warn">An unfinished setup run exists for this server. <button type="button" className="underline" onClick={() => setStep(5)}>Open it</button> to continue or cancel.</Notice>}

    {step === 0 && <fieldset className="grid gap-3">
      <legend className="mb-2 text-sm font-semibold">Choose a template</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {templates.map(template => <label key={template.id} className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3 ${options.templateId === template.id ? 'border-indigo-300/50 bg-indigo-400/10' : 'border-white/10'}`}>
          <input type="radio" name={id + '-template'} className="mt-1 size-4 shrink-0" checked={options.templateId === template.id} onChange={() => update({ templateId: template.id, overrides: {}, decisions: {} })} />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">{template.labels.en} <span className="muted font-normal" lang="th">· {template.labels.th}</span></span>
            <span className="muted block text-xs">{template.description.en}</span>
            <span className="muted mt-1 block text-xs">{template.categories.length} categories · {template.categories.reduce((sum, category) => sum + category.channels.length, 0)} channels · {template.roles.length} roles (none with Administrator)</span>
          </span>
        </label>)}
      </div>
      <label className="grid max-w-xs gap-1 text-sm font-medium">Channel name language
        <select className="field min-h-11" value={options.locale} onChange={event => update({ locale: event.target.value as Locale, overrides: {} })}>
          <option value="en">English</option><option value="th">ไทย (Thai)</option>
        </select>
      </label>
    </fieldset>}

    {step === 1 && <div className="grid gap-4">
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">Name style</legend>
        <div className="grid gap-2 md:grid-cols-3">
          {styles.map(item => {
            const sample = buildPlan({ ...options, styleId: item.id, separator: item.separator[options.tier], overrides: {}, decisions: {} }, emptySnapshot).items
            const category = sample.find(entry => entry.kind === 'category')
            const channel = sample.find(entry => entry.parentKey === category?.key)
            return <label key={item.id} className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-3 ${options.styleId === item.id ? 'border-indigo-300/50 bg-indigo-400/10' : 'border-white/10'}`}>
              <input type="radio" name={id + '-style'} className="mt-1 size-4 shrink-0" checked={options.styleId === item.id}
                onChange={() => update({ styleId: item.id, separator: item.separator[options.tier], overrides: {} })} />
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{item.label.en}</span>
                <span className="muted block text-xs">{item.description.en}</span>
                <span className="mt-2 block rounded-md bg-black/30 px-2 py-1.5 text-xs"><span className="block text-slate-300">{category?.name}</span><span className="block"># {channel?.name}</span></span>
              </span>
            </label>
          })}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-semibold">Characters</legend>
        {(['safe', 'extended'] as Tier[]).map(tier => <label key={tier} className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
          <input type="radio" name={id + '-tier'} className="mt-1 size-4 shrink-0" checked={options.tier === tier}
            onChange={() => update({ tier, separator: style.separator[tier], overrides: {} })} />
          <span>{tier === 'safe' ? 'Safe (recommended)' : 'Extended decorations'}
            <span className="muted block text-xs">{tier === 'safe' ? 'Standard single emoji and basic symbols that display on current iOS, Android and desktop apps.'
              : 'Adds decorative characters such as ꒰ ꒱ ʚ ɞ ୨ ୧ ✦ ♡ from a tested list. Some devices may show them as empty boxes.'}</span></span>
        </label>)}
      </fieldset>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">Separator
          <select className="field min-h-11" value={options.separator} onChange={event => update({ separator: event.target.value })}>
            {separatorChoices.map(choice => <option key={choice} value={choice}>{choice}  ({'a' + choice + 'b'})</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-medium">Channel names
          <select className="field min-h-11" value={options.nameLength} onChange={event => update({ nameLength: event.target.value as 'full' | 'short', overrides: {} })}>
            <option value="full">Full (tickets)</option><option value="short">Short (tckt)</option>
          </select>
        </label>
      </div>
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-4 shrink-0" checked={options.blanks} onChange={event => update({ blanks: event.target.checked })} />
        <span>Experimental: wide spacing with blank characters (ㅤ)<span className="muted block text-xs">Off by default. Discord may change how it treats these characters; ‧ or ・ spacing is used otherwise.</span></span>
      </label>
    </div>}

    {(step === 2 || step === 3) && <div className="grid gap-3 lg:grid-cols-[1.4fr_1fr]">
      <section className="min-w-0 rounded-xl border border-white/10 bg-black/20 p-3" aria-label={step === 2 ? 'Preview' : 'Server check'}>
        {step === 2 && <p className="muted mb-2 text-xs">This is exactly what Prism will send after Discord’s text channel rules (lower case, no spaces). Select the pencil to rename an item.</p>}
        {step === 3 && !serverPlan && <div className="grid gap-2">
          <p className="text-sm">Compare this layout with your server. Nothing is changed yet.</p>
          <button type="button" className="button button-primary min-h-11 w-fit" disabled={busy} onClick={() => void check()}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Shield size={16} aria-hidden />} Check permissions and limits
          </button>
        </div>}
        {(step === 2 || serverPlan) && tree(step === 2 ? 'preview' : 'check')}
      </section>
      <aside className="order-first grid content-start gap-3 lg:order-none">
        {step === 2 && extendedWarning && <div className="grid gap-2 rounded-xl border border-amber-300/30 bg-amber-300/5 p-3 text-sm">
          <p className="flex items-center gap-2 font-semibold"><Smartphone size={16} aria-hidden /> Check on phones first</p>
          <p className="muted text-xs">Decorative characters can show as empty boxes on some iOS, Android or desktop versions. After setup, open the server on each device you use.</p>
          {options.tier === 'extended' && <button type="button" className="button min-h-11 w-fit" onClick={() => update({ tier: 'safe', separator: style.separator.safe, overrides: {} })}>Switch to Safe characters</button>}
        </div>}
        {step === 2 && <p className="muted text-xs">Total: {plan.items.filter(item => item.kind === 'category').length} categories, {plan.items.filter(item => item.parentKey).length} channels and {roles.length} roles. Names over {sidebarWarningLength} characters may be cut off in the sidebar.</p>}
        {step === 3 && serverPlan && <div className="grid gap-2 rounded-xl border border-white/10 p-3 text-sm">
          <p className="font-semibold">Dry run</p>
          <p>{serverPlan.counts.create} to create · {serverPlan.counts.reuse} existing · {serverPlan.counts.skip} skipped</p>
          {serverPlan.counts.blocked > 0 && <p className="text-rose-200">{serverPlan.counts.blocked} need a permission. Fix the permission and check again, or choose Skip.</p>}
          {serverPlan.counts.undecided > 0 && <p className="text-amber-200">{serverPlan.counts.undecided} similar or duplicate names need your choice.</p>}
          <p className="muted text-xs">Channels {serverPlan.limits.channels.current} + {serverPlan.limits.channels.adding} of {serverPlan.limits.channels.max} · Roles {serverPlan.limits.roles.current} + {serverPlan.limits.roles.adding} of {serverPlan.limits.roles.max}</p>
          {serverPlan.limits.overflow.length > 0 && <p className="text-rose-200">This layout would exceed a Discord limit ({serverPlan.limits.overflow.join(', ')}). Skip items or remove unused channels first.</p>}
          <p className="muted text-xs">Your account and Prism: Manage Channels {data.permissions.manageChannels ? 'yes' : 'no'} · Manage Roles {data.permissions.manageRoles ? 'yes' : 'no'} · Community server {data.permissions.community ? 'yes' : 'no'}</p>
          <button type="button" className="button min-h-11 w-fit" disabled={busy} onClick={() => void check()}><RefreshCw size={16} aria-hidden /> Check again</button>
        </div>}
      </aside>
    </div>}

    {step === 4 && serverPlan && <div className="grid gap-3">
      <div className="rounded-xl border border-white/10 p-3 text-sm">
        <p className="font-semibold">Ready to apply</p>
        <ul className="mt-2 grid gap-1">
          <li className="flex items-center gap-2"><Plus size={15} aria-hidden className="text-cyan-200" /> Create {serverPlan.counts.create} items ({serverPlan.items.filter(item => item.action === 'create' && item.kind === 'role').length} roles)</li>
          <li className="flex items-center gap-2"><Check size={15} aria-hidden className="text-emerald-200" /> Keep {serverPlan.counts.reuse} existing items unchanged</li>
          <li className="flex items-center gap-2"><CircleSlash size={15} aria-hidden className="text-slate-300" /> Skip {serverPlan.counts.skip} items</li>
        </ul>
        <p className="muted mt-2 text-xs">Prism creates one item at a time, records progress so a stopped run can continue without duplicates, adds a reason to the Discord audit log, and never deletes or renames anything. New roles are placed below Prism and never get Administrator.</p>
      </div>
      {!serverPlan.canApply && <Notice tone="error">Resolve the blocked, undecided or over-limit items in the Check step first.</Notice>}
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 size-4 shrink-0" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />
        <span>I reviewed the names, checked how decorated names look on mobile, and want Prism to create these items in Discord.</span>
      </label>
      <button type="button" className="button button-primary min-h-11 w-fit" disabled={!confirmed || !serverPlan.canApply || busy} onClick={() => void start()}>
        {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Check size={16} aria-hidden />} Apply to Discord
      </button>
    </div>}

    {step === 5 && (activeRun ? runView(activeRun) : <p className="muted text-sm">No setup run yet.</p>)}

    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    {data.run && !activeRun && step === 0 && <p className="muted text-xs">Last run: {data.run.status} on {new Date(data.run.createdAt).toLocaleString('en')}.</p>}

    {step < 5 && !activeRun && <div className="flex flex-wrap justify-between gap-2">
      <button type="button" className="button min-h-11" disabled={step === 0} onClick={() => setStep(step - 1)}><ChevronLeft size={16} aria-hidden /> Back</button>
      {step < 4 && <button type="button" className="button button-primary min-h-11" disabled={!canNext || busy} onClick={() => {
        setEditing(null)
        if (step === 2) void check()
        setStep(step + 1)
      }}>Next <ChevronRight size={16} aria-hidden /></button>}
    </div>}
  </div>
}
