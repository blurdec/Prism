'use client'

import { useEffect, useId, useState, type ReactNode } from 'react'
import { roleIssueText, type RoleIssue } from '@/lib/safety/roles'
import { retryGet } from '@/lib/dashboard/retry-get'

// Small form building blocks shared by the Wave 2 dashboard panels.

export type PickerRole = { id: string; name: string; managed?: boolean; assignIssue?: RoleIssue | null }
export type PickerChannel = { id: string; name: string; type: number; parentId?: string | null }
export type Result = { tone: 'ok' | 'error' | 'warn'; text: string } | null

export const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export function Notice({ tone = 'muted', children }: { tone?: 'muted' | 'error' | 'ok' | 'warn'; children: ReactNode }) {
  const styles = { muted: 'border-white/10 text-slate-300', error: 'border-rose-400/30 bg-rose-500/10 text-rose-100',
    ok: 'border-emerald-400/30 bg-emerald-500/10 text-emerald-100', warn: 'border-amber-400/30 bg-amber-500/10 text-amber-100' }
  return <p className={`rounded-lg border px-3 py-2 text-sm ${styles[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>{children}</p>
}

export function Toggle({ label, checked, onChange, hint, disabled }: { label: string; checked: boolean; onChange: (value: boolean) => void; hint?: string; disabled?: boolean }) {
  return <label className="flex min-h-11 items-start gap-3 text-sm">
    <input type="checkbox" className="mt-1 size-4 shrink-0" checked={checked} disabled={disabled} onChange={event => onChange(event.target.checked)} />
    <span>{label}{hint && <span className="muted block text-xs">{hint}</span>}</span>
  </label>
}

/** Hint under a field, linked with aria-describedby so it isn't read as part of the label. */
function FieldHint({ id, children }: { id: string; children: ReactNode }) {
  return <span id={id} className="muted text-xs font-normal leading-relaxed">{children}</span>
}

export function NumberField({ label, value, onChange, range, suffix, hint, example }: {
  label: string; value: number; onChange: (value: number) => void; range: readonly [number, number]; suffix?: string
  /** Extra explanation; the allowed range is always shown. */
  hint?: string
  example?: number
}) {
  const id = useId()
  return <div className="grid gap-1 text-sm font-medium">
    <label htmlFor={id}>{label}</label>
    <span className="flex flex-wrap items-center gap-2">
      <input id={id} type="number" inputMode="numeric" className="field min-h-11 w-32" min={range[0]} max={range[1]} value={Number.isFinite(value) ? value : ''}
        placeholder={example === undefined ? undefined : `e.g. ${example}`} aria-describedby={`${id}-hint`}
        onChange={event => onChange(Number(event.target.value))} required />
      {suffix && <span className="muted text-xs font-normal">{suffix}</span>}
    </span>
    <FieldHint id={`${id}-hint`}>{hint ? `${hint} ` : ''}Allowed: {number.format(range[0])}–{number.format(range[1])}{suffix ? ` ${suffix}` : ''}.</FieldHint>
  </div>
}

export function TextField({ label, value, onChange, max, multiline, hint, required = true, placeholder, example, rows = 3 }: {
  label: string; value: string; onChange: (value: string) => void; max: number; multiline?: boolean; hint?: string; required?: boolean; placeholder?: string
  /** Shown as "e.g. …" in the empty field when no placeholder is given. */
  example?: string
  rows?: number
}) {
  const id = useId()
  const props = { id, className: 'field min-h-11 w-full', value, maxLength: max, required, placeholder: placeholder ?? (example ? `e.g. ${example}` : undefined),
    'aria-describedby': hint ? `${id}-hint` : undefined, onChange: (event: { target: { value: string } }) => onChange(event.target.value) }
  return <div className="grid gap-1 text-sm font-medium">
    <span className="flex justify-between gap-2"><label htmlFor={id}>{label}{!required && <span className="muted font-normal"> (optional)</span>}</label>
      <span className="muted text-xs font-normal" aria-hidden>{value.length}/{max}</span></span>
    {multiline ? <textarea rows={rows} {...props} /> : <input {...props} />}
    {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
  </div>
}

/** How to copy an ID in Discord, shared by every ID field. */
export const discordIdHint = 'In Discord, turn on Settings → Advanced → Developer Mode, then right-click the item and choose Copy ID (17–20 digits).'

/** A Discord ID (snowflake) typed by hand. Prefer a picker; use this as the fallback. */
export function IdField({ label, value, onChange, hint = discordIdHint, required = true }: {
  label: string; value: string; onChange: (value: string) => void; hint?: string; required?: boolean
}) {
  const id = useId()
  return <div className="grid gap-1 text-sm font-medium">
    <label htmlFor={id}>{label}</label>
    <input id={id} className="field min-h-11 w-full font-mono" inputMode="numeric" autoComplete="off" spellCheck={false} maxLength={20} pattern="[0-9]{17,20}"
      placeholder="e.g. 1100000000000000000" required={required} aria-describedby={`${id}-hint`} value={value} onChange={event => onChange(event.target.value.trim())} />
    <FieldHint id={`${id}-hint`}>{hint}</FieldHint>
  </div>
}

/**
 * Channel dropdown first; typing an ID by hand stays available behind "Enter an ID instead" for channels Prism can't list.
 */
export function ChannelPicker({ label, value, onChange, channels, empty = 'Choose a channel', hint, optionLabel = channelLabel }: {
  label: string; value: string; onChange: (value: string) => void; channels: PickerChannel[] | null
  empty?: string; hint?: string; optionLabel?: (channel: PickerChannel) => string
}) {
  const listed = !!channels?.some(channel => channel.id === value)
  const [manual, setManual] = useState(() => !!value && channels !== null && !listed)
  const id = useId()
  return <div className="grid gap-2">
    {channels && channels.length > 0 && <div className="grid gap-1 text-sm font-medium">
      <label htmlFor={id}>{label}</label>
      <select id={id} className="field min-h-11 w-full" value={listed ? value : ''} aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={event => { if (event.target.value) { onChange(event.target.value); setManual(false) } }}>
        <option value="">{value && !listed ? `Channel ID ${value} (not in the list)` : empty}</option>
        {channels.map(channel => <option key={channel.id} value={channel.id}>{optionLabel(channel)}</option>)}
      </select>
      {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
    </div>}
    {channels && channels.length > 0
      ? <details className="text-sm" open={manual} onToggle={event => setManual(event.currentTarget.open)}>
        <summary className="muted inline-flex min-h-11 cursor-pointer items-center text-xs">Can’t find the channel? Enter its ID instead</summary>
        {manual && <div className="mt-1"><IdField label="Channel ID" value={value} onChange={onChange} required={false} /></div>}
      </details>
      : <IdField label={label} value={value} onChange={onChange}
        hint={`${channels === null ? 'Prism couldn’t list channels right now, so enter the ID by hand. ' : ''}${discordIdHint}`} />}
  </div>
}

export function SelectField({ label, value, onChange, options, empty, hint }: {
  label: string; value: string | null; onChange: (value: string | null) => void; options: { id: string; label: string; disabled?: boolean }[]; empty: string; hint?: string
}) {
  const id = useId()
  return <div className="grid gap-1 text-sm font-medium">
    <label htmlFor={id}>{label}</label>
    <select id={id} className="field min-h-11 w-full" value={value ?? ''} aria-describedby={hint ? `${id}-hint` : undefined} onChange={event => onChange(event.target.value || null)}>
      <option value="">{empty}</option>
      {options.map(option => <option key={option.id} value={option.id} disabled={option.disabled}>{option.label}</option>)}
    </select>
    {hint && <FieldHint id={`${id}-hint`}>{hint}</FieldHint>}
  </div>
}

export const channelLabel = (channel: PickerChannel) => (channel.type === 4 ? 'Category · ' : channel.type === 2 || channel.type === 13 ? 'Voice · ' : '#') + channel.name
export const roleOptions = (roles: PickerRole[], assignable = false) =>
  roles.map(role => ({ id: role.id, label: role.name + (assignable && role.assignIssue ? ` (unavailable: ${roleIssueText[role.assignIssue]})` : ''), disabled: assignable && !!role.assignIssue }))

/** A "Find" box for long checklists (more than 8 items). Returns the box, or null for short lists, and the items to show. */
export function useListFilter<T>(items: T[], text: (item: T) => string, noun: string) {
  const [query, setQuery] = useState('')
  const id = useId()
  const needle = query.trim().toLowerCase()
  const shown = needle ? items.filter(item => text(item).toLowerCase().includes(needle)) : items
  const box = items.length > 8 ? <div className="grid gap-1">
    <label htmlFor={id} className="sr-only">Find {noun}</label>
    <input id={id} type="search" className="field min-h-10 w-full sm:max-w-xs" placeholder={`Find ${noun}`} value={query} onChange={event => setQuery(event.target.value)} />
    {needle && <span className="muted text-xs" aria-live="polite">{shown.length} of {items.length} {noun}</span>}
  </div> : null
  return { box, shown }
}

export function Checklist({ legend, items, selected, onChange, limit, empty = 'Nothing to choose from yet. Create it in Discord, then reload this page.', noun }: {
  legend: string; items: { id: string; label: string }[]; selected: string[]; onChange: (ids: string[]) => void; limit: number; empty?: string
  /** What the list holds, for the Find box. Defaults to "roles" or "channels" from the legend. */
  noun?: string
}) {
  const { box, shown } = useListFilter(items, item => item.label, noun ?? (/role/i.test(legend) ? 'roles' : /channel/i.test(legend) ? 'channels' : 'items'))
  return <fieldset className="grid gap-2">
    <legend className="text-sm font-medium">{legend} <span className="muted font-normal">({selected.length}/{limit})</span></legend>
    {box}
    <div className="max-h-80 overflow-y-auto rounded-[15px] border border-white/10 p-2">
      {items.length === 0 && <p className="muted p-2 text-sm">{empty}</p>}
      {shown.map(item => {
        const checked = selected.includes(item.id)
        return <label key={item.id} className="flex min-h-11 items-center gap-3 rounded-md px-2 text-sm hover:bg-white/5">
          <input type="checkbox" className="size-4 shrink-0" checked={checked} disabled={!checked && selected.length >= limit}
            onChange={event => onChange(event.target.checked ? [...selected, item.id] : selected.filter(id => id !== item.id))} />
          <span className="min-w-0 break-words">{item.label}</span>
        </label>
      })}
    </div>
  </fieldset>
}

export function errorText(cause: unknown, fallback: string) {
  return cause instanceof Error && cause.name !== 'TimeoutError' && cause.name !== 'AbortError' ? cause.message : fallback
}

/** The server's own message when it sent one, otherwise a plain explanation of the HTTP status. */
export function failureText(response: Response, body: unknown, fallback: string) {
  const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string' ? body.error : null
  if (message) return message
  const wait = Number(response.headers.get('retry-after'))
  if (response.status === 401) return 'Your Discord sign-in has expired. Reload the page and sign in again.'
  if (response.status === 403) return 'Your account or Prism lacks the Discord permission this needs.'
  if (response.status === 429) return wait > 0 ? `Too many requests. Try again in ${Math.ceil(wait)} seconds.` : 'Too many requests. Wait a moment and try again.'
  if (response.status >= 500) return 'Discord or the Prism database didn’t respond. Nothing was changed; try again shortly.'
  return fallback
}

export async function send<T = Record<string, unknown>>(endpoint: string, method: 'PATCH' | 'POST', guildId: string, changes: unknown): Promise<T> {
  const response = await fetch(endpoint, {
    method, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25_000), body: JSON.stringify({ guildId, changes }),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(failureText(response, body, 'Discord or the database did not confirm the change.'))
  return body as T
}

// Loads a dashboard API once per guild (and whenever `reload` changes).
export function useDashboardData<T>(url: string, reload: number) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    retryGet(url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) })
      .then(async response => {
        const body = await response.json().catch(() => null)
        if (controller.signal.aborted) return
        if (!response.ok) throw new Error(failureText(response, body, 'Could not load this page.'))
        setData(body as T)
        setError('')
      })
      .catch(cause => { if (!controller.signal.aborted) setError(errorText(cause, 'Could not load this page.')) })
    return () => controller.abort()
  }, [url, reload])
  return { data, setData, error }
}

export function LoadState({ error, retry }: { error: string; retry: () => void }) {
  if (!error) return <p className="muted text-sm" role="status">Loading from Discord…</p>
  return <div className="space-y-3"><Notice tone="error">{error}</Notice>
    <button type="button" className="button min-h-11" onClick={retry}>Try again</button></div>
}

/** One empty state for every panel: what is missing, why, and what to do next. */
export function EmptyState({ title, reason, action, children }: { title: string; reason: string; action?: string; children?: ReactNode }) {
  return <div className="rounded-[15px] border border-dashed border-white/15 px-4 py-5 text-sm" role="status">
    <p className="font-semibold">{title}</p>
    <p className="muted mt-1 leading-relaxed">{reason}</p>
    {action && <p className="mt-2 leading-relaxed"><span className="font-medium">Next step:</span> {action}</p>}
    {children && <div className="mt-3 flex flex-wrap gap-2">{children}</div>}
  </div>
}

/** Marks sample or preview content so it is never mistaken for live data. */
export function SampleBadge({ label = 'Sample' }: { label?: string }) {
  return <span className="inline-flex items-center rounded-full border border-amber-300/40 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-amber-100">{label}</span>
}

export const newRequestId = () => crypto.randomUUID()

// ---------- Wave 3 helpers ----------

export const shortId = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), byte => 'abcdefghijklmnopqrstuvwxyz0123456789'[byte % 36]).join('')
export const number = new Intl.NumberFormat('en')

// Saves one settings module through PATCH and reports the result, including any slash-command notice.
export function useModuleSave<T>(endpoint: string, guildId: string, module: string, onSaved: (settings: T) => void) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  async function save(settings: T) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      const body = await send<{ settings?: T; reminders?: T; notice?: string | null }>(endpoint, 'PATCH', guildId, { module, settings })
      onSaved((body.settings ?? body.reminders ?? settings) as T)
      setResult(body.notice ? { tone: 'warn', text: 'Saved, with a warning: ' + body.notice } : { tone: 'ok', text: 'Saved. Prism uses the new settings from now on.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the save. Refresh before retrying.') })
    } finally {
      setBusy(false)
    }
  }
  return { busy, result, setResult, save }
}

export function SaveButton({ busy, disabled, label = 'Save' }: { busy: boolean; disabled?: boolean; label?: string }) {
  return <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || disabled}>{busy ? 'Saving…' : label}</button>
}

export function Stats({ items }: { items: [string, string | number][] }) {
  return <dl className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
    {items.map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border border-white/10 p-3">
      <dt className="muted text-xs">{label}</dt><dd className="break-words text-lg font-semibold">{typeof value === 'number' ? number.format(value) : value}</dd>
    </div>)}
  </dl>
}

const swatches = [
  ['#a5a1ff', 'Prism'], ['#67e8f9', 'Cyan'], ['#60a5fa', 'Blue'], ['#34d399', 'Green'], ['#facc15', 'Yellow'],
  ['#fb923c', 'Orange'], ['#f87171', 'Red'], ['#f9a8d4', 'Pink'], ['#c084fc', 'Purple'], ['#f4f4f5', 'White'], ['#18181b', 'Black'],
] as const

/** Colour choice: one-click swatches, the system picker, and a hex box. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const id = useId()
  const [draft, setDraft] = useState(value)
  useEffect(() => setDraft(value), [value])
  const current = value.toLowerCase()
  return <fieldset className="grid gap-2 text-sm">
    <legend className="mb-1">{label}</legend>
    <div className="flex flex-wrap items-center gap-2">
      {swatches.map(([hex, name]) => <button key={hex} type="button" title={name} aria-label={name} aria-pressed={current === hex}
        onClick={() => onChange(hex)}
        className={'size-7 rounded-full border border-white/20 outline-offset-2 focus-visible:outline-2 focus-visible:outline-indigo-300 ' + (current === hex ? 'ring-2 ring-white ring-offset-2 ring-offset-zinc-950' : '')}
        style={{ background: hex }} />)}
      <label className="relative grid size-7 cursor-pointer place-items-center rounded-full border border-dashed border-white/40 text-xs" title="Custom">
        <span aria-hidden>+</span>
        <input aria-label={label + ' (custom)'} type="color" value={value} onChange={event => onChange(event.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
      </label>
      <input id={id} aria-label={label + ' (hex)'} className="field w-28 font-mono" value={draft} maxLength={7}
        onChange={event => { const next = event.target.value.trim(); setDraft(next); if (/^#[0-9a-f]{6}$/i.test(next)) onChange(next.toLowerCase()) }}
        onBlur={() => setDraft(value)} />
    </div>
  </fieldset>
}
