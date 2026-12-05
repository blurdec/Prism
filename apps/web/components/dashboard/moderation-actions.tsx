'use client'

import { discordIdHint } from './form-kit'
import { useState, type FormEvent } from 'react'
import { parseResourceChange } from '@/lib/dashboard/resource-changes'

export function ModerationActions({ guildId }: { guildId: string }) {
  const [action, setAction] = useState('timeout')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const input = new FormData(event.currentTarget)
    const change = parseResourceChange({
      kind: 'moderation', action, userId: input.get('member'), reason: input.get('reason'),
      minutes: action === 'timeout' ? Number(input.get('duration')) : 0,
    })
    if (!change || change.kind !== 'moderation') {
      setResult({ ok: false, message: 'Check the member ID, reason, and duration.' })
      return
    }
    if (!window.confirm(`Apply this ${action} action to Discord member ${change.userId}?`)) return
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch('/api/dashboard/resources', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, changes: change }), signal: AbortSignal.timeout(15_000),
      })
      if (response.ok) {
        const data = response.status === 200 ? await response.json().catch(() => null) as { warning?: string } | null : null
        setResult({ ok: true, message: data?.warning ?? 'Discord confirmed the moderation action and Prism recorded a case.' })
      }
      else {
        const data = await response.json().catch(() => null) as { error?: string } | null
        setResult({ ok: false, message: data?.error ?? 'Discord did not confirm the moderation action.' })
      }
    } catch {
      setResult({ ok: false, message: 'Request could not be confirmed. Check Discord before trying again.' })
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="max-w-xl">
    <fieldset className="grid min-w-0 gap-3" disabled={busy}>
      <label className="grid gap-1 text-sm font-medium">Discord member ID
        <input name="member" className="field min-h-11 w-full" required inputMode="numeric" pattern="[0-9]{17,20}" maxLength={20} placeholder="e.g. 1100000000000000000" />
              <span className="muted text-xs font-normal leading-relaxed">{discordIdHint}</span>
      </label>
      <label className="grid gap-1 text-sm font-medium">Action
        <select className="field min-h-11 w-full" value={action} onChange={event => { setAction(event.target.value); setResult(null) }}>
          <option value="timeout">Timeout</option><option value="kick">Kick</option><option value="ban">Ban</option>
        </select>
      </label>
      {action === 'timeout' && <label className="grid gap-1 text-sm font-medium">Duration
        <select name="duration" className="field min-h-11 w-full" defaultValue="10">
          <option value="0">Remove timeout</option><option value="10">10 minutes</option><option value="60">1 hour</option>
          <option value="1440">1 day</option><option value="10080">7 days</option><option value="40320">28 days</option>
        </select>
      </label>}
      <label className="grid gap-1 text-sm font-medium">Audit reason
        <input name="reason" className="field min-h-11 w-full" required maxLength={90} placeholder="e.g. Repeated spam after a warning" />
              <span className="muted text-xs font-normal leading-relaxed">Saved in Discord’s audit log. Up to 90 characters.</span>
      </label>
      <button type="submit" className="button button-primary min-h-11 w-fit">{busy ? 'Submitting…' : 'Review and apply'}</button>
    </fieldset>
    {result && <p className={`mt-3 text-sm ${result.ok ? 'text-emerald-200' : 'text-rose-200'}`} role={result.ok ? 'status' : 'alert'}>{result.message}</p>}
  </form>
}
