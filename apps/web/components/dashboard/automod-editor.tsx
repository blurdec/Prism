'use client'

import { useEffect, useState, type FormEvent } from 'react'
import { RefreshCw } from 'lucide-react'
import type { AutoModRule } from '@/types/automod'
import { retryGet } from '@/lib/dashboard/retry-get'
import { looksLikeScam, scamTimeouts } from '@/lib/safety/scam-patterns'

const filters = {
  content: { title: 'Spam content', description: 'Block messages Discord identifies as spam.' },
  mentions: { title: 'Mention spam', description: 'Block messages that exceed the number of unique people and roles allowed per message.' },
  scam: { title: 'กันลิงก์หลอกลวง · Scam links', description: 'Block fake Nitro and Steam gift links and look-alike Discord or Steam addresses before anyone sees them. Real discord.com, discord.gift and steamcommunity.com links are never blocked. Works without the Member Worker.' },
}
const timeoutLabels: Record<number, string> = { 0: 'No timeout', 10: '10 minutes', 60: '1 hour', 1440: '1 day', 10080: '7 days' }

async function readResponse(response: Response) {
  const result = await response.json()
  if (!response.ok) throw new Error(result.error || 'Discord could not complete the request.')
  return result
}

export function AutoModEditor({ guildId }: { guildId: string }) {
  const [rules, setRules] = useState<AutoModRule[]>([])
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<AutoModRule['kind'] | null>(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [channels, setChannels] = useState<{ id: string; name: string }[]>([])
  const [sample, setSample] = useState('')

  useEffect(() => {
    const abort = new AbortController()
    void retryGet('/api/embeds/channels?guildId=' + encodeURIComponent(guildId), { signal: abort.signal, cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then((result: { channels?: { id: string; name: string }[] } | null) => { if (!abort.signal.aborted && Array.isArray(result?.channels)) setChannels(result.channels) })
      .catch(() => { /* The alert channel list stays empty; alerts are optional. */ })
    return () => abort.abort()
  }, [guildId])

  useEffect(() => {
    const abort = new AbortController()
    void retryGet('/api/dashboard/automod?guildId=' + encodeURIComponent(guildId), { signal: abort.signal, cache: 'no-store' })
      .then(readResponse)
      .then(result => { if (!abort.signal.aborted) setRules(result.rules) })
      .catch((failure: unknown) => {
        if (!abort.signal.aborted) setError(failure instanceof Error ? failure.message : 'Could not load AutoMod.')
      })
      .finally(() => { if (!abort.signal.aborted) setLoading(false) })
    return () => abort.abort()
  }, [guildId, revision])

  function refresh() {
    setLoading(true)
    setRules([])
    setError('')
    setMessage('')
    setRevision(value => value + 1)
  }

  async function save(event: FormEvent<HTMLFormElement>, rule: AutoModRule) {
    event.preventDefault()
    if (saving || rule.source === 'discord') return
    const data = new FormData(event.currentTarget)
    setSaving(rule.kind)
    setError('')
    setMessage('')
    try {
      const response = await fetch('/api/dashboard/automod', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          guildId,
          changes: {
            kind: rule.kind,
            enabled: data.has('enabled'),
            mentionLimit: Number(data.get('mentionLimit')),
            detectRaids: data.has('detectRaids'),
            alertChannelId: String(data.get('alertChannelId') ?? '') || null,
            timeoutMinutes: Number(data.get('timeoutMinutes') ?? 0),
          },
        }),
      })
      const { rule: saved } = await readResponse(response) as { rule: AutoModRule }
      setRules(current => current.map(item => item.kind === saved.kind ? saved : item))
      setMessage(filters[saved.kind].title + ' settings saved to Discord.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save. Refresh to verify the rule in Discord.')
    } finally {
      setSaving(null)
    }
  }

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="muted text-sm">Your account and Prism each need Manage Server.</p>
      <button type="button" className="button min-h-11" disabled={loading || saving !== null} onClick={refresh}>
        <RefreshCw size={16} aria-hidden /> Refresh rules
      </button>
    </div>
    {loading && <p role="status" className="muted text-sm">Checking Discord rules…</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-sm text-rose-100">{error}</p>}
    {message && <p role="status" className="text-sm text-emerald-200">{message}</p>}
    {!loading && <div className="grid items-start gap-4 xl:grid-cols-2">
      {rules.map(rule => <form key={JSON.stringify([revision, rule])} onSubmit={event => void save(event, rule)}
        className="min-w-0 space-y-4 rounded-xl border border-white/10 bg-white/5 p-4 sm:p-5">
        <div>
          <h3 className="text-lg font-semibold">{filters[rule.kind].title}</h3>
          <p className="muted mt-1 text-sm">{filters[rule.kind].description}</p>
          <p className={rule.enabled && rule.blocks ? 'mt-3 text-sm font-medium text-emerald-200' : 'muted mt-3 text-sm'}>
            {rule.enabled ? (rule.blocks ? 'Blocking messages' : 'Enabled · no block action') : 'Off'}
          </p>
        </div>
        {rule.source === 'discord' ? <p className="muted text-sm">A rule already exists. Edit it in Discord under Server Settings → AutoMod.</p>
          : <fieldset disabled={saving !== null} className="space-y-4">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="enabled" defaultChecked={rule.enabled} /> Enable blocking</label>
            {rule.kind === 'mentions' && <>
              <label className="block text-sm">Mentions allowed per message
                <input name="mentionLimit" type="number" min={1} max={50} step={1} defaultValue={rule.mentionLimit} required placeholder="e.g. 5" aria-describedby="mention-limit-hint"
                  className="mt-2 block w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-white" />
              </label>
              <p id="mention-limit-hint" className="muted text-xs">Discord blocks messages that mention more people or roles than this. Allowed: 1–50.</p>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="detectRaids" defaultChecked={rule.detectRaids} /> Detect mention raids</label>
            </>}
            {rule.kind === 'scam' && <>
              <label className="block text-sm">Alert channel (optional)
                <select name="alertChannelId" defaultValue={rule.alertChannelId ?? ''} className="mt-2 block min-h-11 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-white">
                  <option value="">No alert</option>
                  {rule.alertChannelId && !channels.some(channel => channel.id === rule.alertChannelId) && <option value={rule.alertChannelId}>Current channel</option>}
                  {channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
                </select>
              </label>
              <label className="block text-sm">Time out the sender
                <select name="timeoutMinutes" defaultValue={rule.timeoutMinutes} className="mt-2 block min-h-11 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-white">
                  {scamTimeouts.map(minutes => <option key={minutes} value={minutes}>{timeoutLabels[minutes]}</option>)}
                </select>
              </label>
              <p className="muted text-xs">Members with Manage Server or Administrator, and protected roles, are never blocked. Hacked accounts often post these links: a timeout stops them while the owner recovers the account.</p>
              <label className="block text-sm">ลองวางข้อความเพื่อทดสอบ · Try a message
                <input value={sample} onChange={event => setSample(event.target.value)} placeholder="e.g. free nitro https://dlscord.gift/abc"
                  className="mt-2 block min-h-11 w-full rounded-lg border border-white/15 bg-black/25 px-3 py-2 text-white" />
              </label>
              {sample && <p role="status" className={looksLikeScam(sample) ? 'text-sm text-rose-200' : 'text-sm text-emerald-200'}>
                {looksLikeScam(sample) ? '⛔ Prism จะบล็อกข้อความนี้ · Would be blocked' : '✅ ส่งได้ปกติ · Would be allowed'}</p>}
            </>}
            <button type="submit" className="button button-primary min-h-11">{saving === rule.kind ? 'Saving…' : 'Save rule'}</button>
          </fieldset>}
      </form>)}
    </div>}
  </div>
}
