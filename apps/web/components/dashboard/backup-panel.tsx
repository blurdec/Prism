'use client'

import { useState, type ChangeEvent } from 'react'
import { Notice } from './form-kit'

const endpoint = '/api/dashboard/backup'
type Result = { tone: 'ok' | 'warn' | 'error'; text: string }

export function BackupPanel({ guildId }: { guildId: string }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)

  async function restore(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file || busy) return
    if (file.size > 256 * 1024) { setResult({ tone: 'error', text: 'The file is larger than 256 KB. Choose a Prism settings backup.' }); return }
    let backup: unknown
    try { backup = JSON.parse(await file.text()) } catch { setResult({ tone: 'error', text: 'This file is not valid JSON.' }); return }
    if (!window.confirm('Replace the matching settings in this server with the ones in the backup? Modules not in the file stay as they are. Live alerts are only added, paused.')) return
    setBusy(true)
    setResult(null)
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(25_000),
        body: JSON.stringify({ guildId, changes: backup }),
      })
      const body = await response.json().catch(() => null)
      if (!response.ok) throw new Error(body?.error ?? 'Nothing was restored.')
      const skipped = (body.skipped as { module: string; reason: string }[]).map(item => `${item.module}: ${item.reason}`)
      const restored = body.restored as string[]
      setResult({
        tone: skipped.length || body.notice ? 'warn' : 'ok',
        text: [restored.length ? `Restored ${restored.join(', ')}. Reload the dashboard to see them.` : 'Nothing was restored.',
          ...skipped.map(line => 'Skipped ' + line), body.notice].filter(Boolean).join(' '),
      })
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm the restore. Restoring the same file again is safe.' })
    } finally {
      setBusy(false)
    }
  }

  return <section className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="backup-title">
    <h3 id="backup-title" className="text-base font-semibold">Backup & restore</h3>
    <p className="muted text-sm leading-relaxed">Download the settings Prism stores for this server as a JSON file: safety, cases, tickets, levels, commands and the other modules on this dashboard.
      It holds no tokens or member data. Welcome, goodbye and welcome-DM messages and live alert accounts are included. Live alerts come back paused and never replace an account this server already has: turn each one on in Live alerts. AutoMod rules are not included because they live in Discord.
      Restoring checks every module again and skips any that use roles or channels this server does not have. Manage Server only.</p>
    <div className="flex flex-wrap gap-3">
      <a className="button min-h-11" href={`${endpoint}?guildId=${encodeURIComponent(guildId)}`} download>Download backup</a>
      <label className={`button min-h-11 ${busy ? 'opacity-60' : 'cursor-pointer'}`}>
        {busy ? 'Restoring…' : 'Restore from file'}
        <input type="file" accept="application/json,.json" className="sr-only" disabled={busy} onChange={event => void restore(event)} />
      </label>
    </div>
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
  </section>
}
