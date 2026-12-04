'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { roleIssueText, type RoleIssue } from '@/lib/safety/roles'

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

export function NumberField({ label, value, onChange, range, suffix }: { label: string; value: number; onChange: (value: number) => void; range: readonly [number, number]; suffix?: string }) {
  return <label className="grid gap-1 text-sm font-medium">{label}
    <span className="flex flex-wrap items-center gap-2">
      <input type="number" inputMode="numeric" className="field min-h-11 w-32" min={range[0]} max={range[1]} value={Number.isFinite(value) ? value : ''}
        onChange={event => onChange(Number(event.target.value))} required />
      {suffix && <span className="muted text-xs font-normal">{suffix}</span>}
    </span>
  </label>
}

export function TextField({ label, value, onChange, max, multiline, hint, required = true, placeholder }: {
  label: string; value: string; onChange: (value: string) => void; max: number; multiline?: boolean; hint?: string; required?: boolean; placeholder?: string
}) {
  const props = { className: 'field min-h-11 w-full', value, maxLength: max, required, placeholder, onChange: (event: { target: { value: string } }) => onChange(event.target.value) }
  return <label className="grid gap-1 text-sm font-medium">
    <span className="flex justify-between gap-2">{label}<span className="muted text-xs font-normal">{value.length}/{max}</span></span>
    {multiline ? <textarea rows={3} {...props} /> : <input {...props} />}
    {hint && <span className="muted text-xs font-normal">{hint}</span>}
  </label>
}

export function SelectField({ label, value, onChange, options, empty, hint }: {
  label: string; value: string | null; onChange: (value: string | null) => void; options: { id: string; label: string; disabled?: boolean }[]; empty: string; hint?: string
}) {
  return <label className="grid gap-1 text-sm font-medium">{label}
    <select className="field min-h-11 w-full" value={value ?? ''} onChange={event => onChange(event.target.value || null)}>
      <option value="">{empty}</option>
      {options.map(option => <option key={option.id} value={option.id} disabled={option.disabled}>{option.label}</option>)}
    </select>
    {hint && <span className="muted text-xs font-normal">{hint}</span>}
  </label>
}

export const channelLabel = (channel: PickerChannel) => (channel.type === 4 ? 'Category · ' : channel.type === 2 || channel.type === 13 ? 'Voice · ' : '#') + channel.name
export const roleOptions = (roles: PickerRole[], assignable = false) =>
  roles.map(role => ({ id: role.id, label: role.name + (assignable && role.assignIssue ? ` (unavailable: ${roleIssueText[role.assignIssue]})` : ''), disabled: assignable && !!role.assignIssue }))

export function Checklist({ legend, items, selected, onChange, limit }: {
  legend: string; items: { id: string; label: string }[]; selected: string[]; onChange: (ids: string[]) => void; limit: number
}) {
  return <fieldset className="grid gap-2">
    <legend className="text-sm font-medium">{legend} <span className="muted font-normal">({selected.length}/{limit})</span></legend>
    <div className="max-h-56 overflow-y-auto rounded-[15px] border border-white/10 p-2">
      {items.length === 0 && <p className="muted p-2 text-sm">Nothing to choose from.</p>}
      {items.map(item => {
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

export async function send<T = Record<string, unknown>>(endpoint: string, method: 'PATCH' | 'POST', guildId: string, changes: unknown): Promise<T> {
  const response = await fetch(endpoint, {
    method, headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25_000), body: JSON.stringify({ guildId, changes }),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) throw new Error(body?.error ?? 'Discord or the database did not confirm the change.')
  return body as T
}

// Loads a dashboard API once per guild (and whenever `reload` changes).
export function useDashboardData<T>(url: string, reload: number) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    fetch(url, { signal: AbortSignal.any([controller.signal, AbortSignal.timeout(15_000)]) })
      .then(async response => {
        const body = await response.json().catch(() => null)
        if (!response.ok) throw new Error(body?.error ?? 'Could not load this page.')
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
      setResult(body.notice ? { tone: 'warn', text: 'Saved. ' + body.notice } : { tone: 'ok', text: 'Saved.' })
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
