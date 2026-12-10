'use client'

import { useState, type FormEvent } from 'react'
import type { AutoReactRule } from '@/lib/community/auto-reacts'
import { reactionLabel } from '@/lib/community/reaction-roles'
import { errorText, LoadState, Notice, SelectField, send, TextField, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/auto-reacts'
type Loaded = {
  channels: { id: string; name: string; canReact: boolean }[]
  rules: AutoReactRule[]
  relayConfigured: boolean
}

export function AutoReactsPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const [result, setResult] = useState<Result>(null)
  const [busy, setBusy] = useState(false)
  const [channelId, setChannelId] = useState<string | null>(null)
  const [reaction, setReaction] = useState('')
  const refresh = () => {
    setData(null)
    setReload(value => value + 1)
  }

  async function save(id: string, value: string | null) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, { channelId: id, reaction: value })
      setResult({ tone: 'ok', text: value ? 'Auto Reacts rule saved.' : 'Auto Reacts rule removed.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change.') })
    } finally {
      refresh()
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (channelId && reaction.trim()) void save(channelId, reaction.trim())
  }

  if (!data || error) return <div className="grid gap-3">
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <LoadState error={error} retry={refresh} />
  </div>
  const available = data.channels.filter(channel => channel.canReact)
  return <div className="grid min-w-0 gap-5">
    {!data.relayConfigured && <Notice tone="warn">You can save rules now. Reactions start once Prism reconnects to Discord messages.</Notice>}
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <p className="muted text-sm">Prism adds a chosen reaction to new member messages in the selected channel, up to once every five seconds. Saving a channel again replaces its rule.</p>
    {!available.length && <Notice>Prism needs View Channel, Read Message History and Add Reactions in a channel you can read.</Notice>}
    <form onSubmit={submit} className="max-w-2xl">
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <SelectField label="Channel" value={channelId} onChange={setChannelId} empty="Choose a channel"
          options={available.map(channel => ({ id: channel.id, label: '#' + channel.name }))} />
        <TextField label="Reaction" example="U+2705" value={reaction} onChange={setReaction} max={160}
          hint="Enter a Unicode code point such as U+2705 or a reaction from this server as name:ID." />
        <button type="submit" className="button hotspot-button min-h-11 w-fit"
          disabled={busy || !available.some(channel => channel.id === channelId) || !reaction.trim()}>{busy ? 'Saving…' : 'Save reaction'}</button>
      </fieldset>
    </form>
    <section className="grid gap-2">
      <h3 className="text-base font-semibold">Configured channels</h3>
      {data.rules.length === 0 ? <p className="muted text-sm">No Auto Reacts rules configured.</p> :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.rules.map(rule => {
            const channel = data.channels.find(item => item.id === rule.channelId)
            return <li key={rule.channelId} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <div className="min-w-0 text-sm">
                <p className="break-words">{channel ? '#' + channel.name : 'Deleted channel'} · {reactionLabel(rule.key)}</p>
                {channel && !channel.canReact && <span className="muted text-xs">Prism cannot currently add reactions in this channel.</span>}
              </div>
              <button className="button min-h-11" type="button" disabled={busy} onClick={() => void save(rule.channelId, null)}>Remove rule</button>
            </li>
          })}
        </ul>}
    </section>
  </div>
}
