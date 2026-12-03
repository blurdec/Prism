'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'

type Option = { id: string; name: string }
type Choices = { roles: Option[]; channels: Option[] }
const endpoint = '/api/dashboard/button-roles'

export function ButtonRoleEditor({ guildId }: { guildId: string }) {
  const [options, setOptions] = useState<Choices | null>(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [url, setUrl] = useState('')
  const [reload, setReload] = useState(0)
  const attempt = useRef<{ key: string; nonce: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await fetch(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        setOptions(data as Choices)
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load Discord settings.')
      }
    }
    void load()
    return () => controller.abort()
  }, [guildId, reload])

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending || url) return
    const form = new FormData(event.currentTarget)
    const changes = { roleId: form.get('roleId'), channelId: form.get('channelId'), message: form.get('message') }
    const key = JSON.stringify(changes)
    const current = attempt.current?.key === key ? attempt.current : { key, nonce: crypto.randomUUID().replaceAll('-', '').slice(0, 24) }
    attempt.current = current
    setSending(true)
    setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ guildId, changes: { ...changes, nonce: current.nonce } }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setUrl(data.url)
      attempt.current = null
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm delivery. Check Discord before retrying.')
    } finally {
      setSending(false)
    }
  }

  if (!options) return error
    ? <div className="space-y-3"><p role="alert" className="text-rose-200">{error}</p><button type="button" className="button" onClick={() => { setError(''); setReload(value => value + 1) }}>Try again</button></div>
    : <p role="status" className="muted">Loading Discord roles and channels…</p>

  if (!options.roles.length || !options.channels.length) return <p className="muted">
    {!options.roles.length ? 'No eligible roles. Give Prism Manage Roles and move its role above an ordinary member role. Your account also needs permission to manage that role.'
      : 'No eligible text channels. Check that you and Prism can view the channel, send messages and embed links.'}
  </p>

  return <form className="space-y-4" onSubmit={publish}>
    <fieldset disabled={sending || Boolean(url)} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Discord channel
        <select className="field" name="channelId" defaultValue="" required>
          <option value="" disabled>Choose channel</option>
          {options.channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm">Role members can choose
        <select className="field" name="roleId" defaultValue="" required>
          <option value="" disabled>Choose role</option>
          {options.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm sm:col-span-2">Panel message
        <textarea className="field" name="message" rows={3} maxLength={500} defaultValue="Choose whether you want this role." required />
      </label>
    </fieldset>
    <p className="muted text-sm">Prism posts a message with Get role and Remove role buttons. To stop new sign-ups, delete that message in Discord.</p>
    {url ? <div role="status" className="flex flex-wrap items-center gap-3">
      <a href={url} className="button" target="_blank" rel="noopener noreferrer">Open published panel in Discord</a>
      <button type="button" className="button" onClick={() => setUrl('')}>Publish another panel</button>
    </div> : <button type="submit" className="button button-primary" disabled={sending}>{sending ? 'Publishing…' : 'Publish panel to Discord'}</button>}
    {error && <p role="alert" className="text-rose-200">{error}</p>}
  </form>
}
