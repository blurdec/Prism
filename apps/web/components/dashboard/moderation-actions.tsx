'use client'

import { MemberPicker } from './member-picker'
import { useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { parseResourceChange } from '@/lib/dashboard/resource-changes'

export function ModerationActions({ guildId }: { guildId: string }) {
  const thai = useLocale() === 'th'
  const t = (th: string, en: string) => thai ? th : en
  const [action, setAction] = useState('timeout')
  const [busy, setBusy] = useState(false)
  const [target, setTarget] = useState<{ id: string; name: string } | null>(null)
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
      setResult({ ok: false, message: action === 'unban' ? t('กรอก ID ผู้ใช้ Discord พร้อมเหตุผล', 'Enter the Discord user ID and a reason.') : 'Choose a member, then add a reason and duration.' })
      return
    }
    const who = target?.id === change.userId ? `${target.name} (${change.userId})` : `Discord member ${change.userId}`
    if (!window.confirm(`Apply this ${action} action to ${who}?`)) return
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
      <label className="grid gap-1 text-sm font-medium">Action
        <select className="field min-h-11 w-full" value={action} onChange={event => { setAction(event.target.value); setResult(null) }}>
          <option value="timeout">Timeout</option><option value="kick">Kick</option><option value="ban">Ban</option><option value="unban">{t('ปลดแบน', 'Unban')}</option>
        </select>
      </label>
      {action === 'unban' ? <label className="grid gap-1 text-sm font-medium">{t('ID ผู้ใช้ที่ถูกแบน', 'Banned user’s Discord ID')}
        <input className="field min-h-11 w-full" name="member" inputMode="numeric" pattern="[1-9][0-9]{16,19}" maxLength={20} required />
      </label> : <MemberPicker guildId={guildId} label="Member" name="member" required
        onChange={(id, member) => setTarget(member ? { id, name: member.name } : null)} />}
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
