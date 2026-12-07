'use client'

import { useEffect, useId, useState, type FormEvent } from 'react'
import type { StickySettings } from '@/lib/community/sticky-server'
import type { StickyChange } from '@/lib/community/sticky'
import { retryGet } from '@/lib/dashboard/retry-get'

type Data = {
  channels: { id: string; name: string }[]
  rules: (Omit<StickySettings, 'expiresAt'> & { expiresAt: string | null })[]
  unavailableChannels: string[]
  relayConfigured: boolean
}

function localDateTime(value: string | null | undefined) {
  if (!value) return ''
  const date = new Date(value)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

const endpoint = '/api/dashboard/sticky-messages'

export function StickyEditor({ guildId }: { guildId: string }) {
  const channelField = useId()
  const [data, setData] = useState<Data | null>(null)
  const [channelId, setChannelId] = useState('')
  const [content, setContent] = useState('')
  const [expires, setExpires] = useState('')
  const [seconds, setSeconds] = useState('300')
  const [revision, setRevision] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    retryGet(endpoint + '?' + new URLSearchParams({ guildId }), { signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Could not load sticky messages.')
        if (!controller.signal.aborted) setData(body)
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load sticky messages.')
      })
    return () => controller.abort()
  }, [guildId, revision])

  function select(id: string) {
    const rule = data?.rules.find(item => item.channelId === id)
    setChannelId(id)
    setContent(rule?.content ?? '')
    setSeconds(String(rule?.cooldownSeconds ?? 300))
    setExpires(localDateTime(rule?.expiresAt))
    setNotice('')
    setError('')
  }

  async function save(change: StickyChange) {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, changes: change }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Could not save the sticky message.')
      if (change.content === null && channelId === change.channelId) select('')
      setNotice(change.content === null ? 'Sticky disabled. Its last Discord post stays in the channel.' : 'Sticky saved.')
      setRevision(value => value + 1)
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not save the sticky message.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || !channelId || !content.trim()) return
    const expiry = expires ? new Date(expires) : null
    if (expiry && (!Number.isFinite(expiry.getTime()) || expiry.getTime() <= Date.now())) {
      setError('Choose an expiration in the future, or clear it to keep reposting.')
      return
    }
    void save({ channelId, content, cooldownSeconds: Number(seconds), expiresAt: expiry?.toISOString() ?? null })
  }

  if (!data && !error) return <p role="status" className="muted text-sm">Loading channels and sticky messages…</p>

  const active = data?.rules.find(rule => rule.channelId === channelId)
  return <div className="grid gap-4">
    {error && <div className="grid gap-2">
      <p role="alert" className="text-sm text-red-300">{error}</p>
      <button type="button" className="button min-h-11 w-fit" onClick={() => { setError(''); setRevision(value => value + 1) }}>Reload settings</button>
    </div>}
    {notice && <p role="status" className="text-sm text-emerald-300">{notice}</p>}
    {data && <>
      {!data.relayConfigured && <p className="text-sm text-amber-200">The Member Worker relay is unconfigured. You can save rules now. Prism will refresh them once the worker is connected.</p>}
      <p className="muted text-sm">Prism reposts the message after a member chats in the selected channel, up to once per cooldown. It removes its previous copy after posting a new one. Mentions never send pings.</p>
      {data.channels.length ? <form onSubmit={submit}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          <div className="grid gap-1 text-sm">
            <label htmlFor={channelField}>Channel</label>
            <select id={channelField} className="field min-h-11 w-full" value={channelId} onChange={event => select(event.target.value)} required>
              <option value="" disabled>Select a channel</option>
              {data.channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}{data.rules.some(rule => rule.channelId === channel.id) ? ' — configured' : ''}</option>)}
            </select>
          </div>
          <label className="grid gap-1 text-sm">Message
            <textarea className="field w-full resize-y" rows={4} maxLength={2000} required value={content} placeholder="e.g. 📌 Read #rules first. Post buy/sell offers in #market only." onChange={event => setContent(event.target.value)} />
          </label>
          <label className="grid gap-1 text-sm">Cooldown in seconds
            <input type="number" className="field min-h-11 w-full max-w-48" min={60} max={3600} required value={seconds} placeholder="e.g. 300" onChange={event => setSeconds(event.target.value)} />
              <span className="muted text-xs font-normal leading-relaxed">Prism reposts at most once per cooldown. Allowed: 60–3,600 seconds.</span>
          </label>
          <label className="grid gap-1 text-sm">Stop reposting at (optional)
            <input type="datetime-local" className="field min-h-11 w-full max-w-xs" value={expires} onChange={event => setExpires(event.target.value)} />
              <span className="muted text-xs font-normal leading-relaxed">Leave empty to keep reposting until you remove it.</span>
            <span className="muted text-xs">Uses your browser’s time zone. The last Discord post stays in the channel.</span>
          </label>
          {active?.expired
            ? <p className="text-sm text-amber-200">This sticky has expired. Update or clear its expiration to resume reposting.</p>
            : active?.lastError ? <p className="text-sm text-amber-200">The last post failed (HTTP {active.lastError}). Check Prism’s channel permissions and try again after the cooldown.</p>
            : active && <p className="muted text-sm">{active.messageId ? 'Prism has posted a copy in this channel.' : 'Waiting for a message from a member.'}</p>}
          <div className="flex flex-wrap gap-2">
            <button className="button hotspot-button min-h-11" disabled={!channelId || !content.trim()} type="submit">{busy ? 'Saving…' : 'Save sticky'}</button>
            {active && <button className="button min-h-11" type="button" onClick={() => void save({ channelId, content: null })}>Disable sticky</button>}
          </div>
        </fieldset>
      </form> : <p className="muted text-sm">There are no channels where both you and Prism can send messages.</p>}
      {data.unavailableChannels.map(id => <div key={id} className="flex flex-wrap items-center gap-2 text-sm">
        <span className="muted break-all">Unavailable channel ({id})</span>
        <button type="button" className="button min-h-11" disabled={busy} onClick={() => void save({ channelId: id, content: null })}>Disable sticky</button>
      </div>)}
    </>}
  </div>
}
