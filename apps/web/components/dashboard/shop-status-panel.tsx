'use client'

import { useState, type FormEvent } from 'react'
import { weekdays, type Shop, type ShopView } from '@/lib/community/shop'
import { LoadState, Notice, SelectField, TextField, Toggle, errorText, send, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/shop-status'
const defaults: Shop = {
  enabled: false, channelId: '', zone: 'Asia/Bangkok', days: [1, 2, 3, 4, 5], opens: '09:00', closes: '18:00',
  openName: 'shop-open', closedName: 'shop-closed',
}
type Loaded = { channels: { id: string; name: string }[]; view: ShopView | null; relayConfigured: boolean }

export function ShopStatusPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [draft, setDraft] = useState<Shop | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  const rule = draft ?? data.view?.rule ?? defaults
  const update = (patch: Partial<Shop>) => { setDraft({ ...rule, ...patch }); setResult(null) }
  const available = data.channels.some(channel => channel.id === rule.channelId)
  const options = data.channels.map(channel => ({ id: channel.id, label: '#' + channel.name }))
  if (rule.channelId && !available) options.push({ id: rule.channelId, label: 'Previously selected channel (unavailable)' })

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, rule)
      setResult({ tone: 'ok', text: 'Schedule saved.' })
      setReload(value => value + 1)
    } catch (error) {
      setResult({ tone: 'error', text: errorText(error, 'Could not save the shop schedule.') })
    } finally {
      setBusy(false)
    }
  }

  return <div className="grid min-w-0 gap-4">
    {!data.relayConfigured && <Notice tone="warn">The Member Worker relay is unconfigured. Saved schedules will start once the worker is connected.</Notice>}
    {data.view?.issue && <Notice tone="warn">{data.view.issue}</Notice>}
    {data.view?.state && <p role="status" className="muted text-sm">Last verified name: {data.view.state}.</p>}
    {data.channels.length === 0 && <Notice tone="warn">Choose a server where you and Prism have View Channel and Manage Channels.</Notice>}
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 max-w-2xl gap-4">
        <Toggle label="Enable scheduled renames" checked={rule.enabled} onChange={enabled => update({ enabled })} />
        <SelectField label="Status channel" value={rule.channelId || null} onChange={channelId => update({ channelId: channelId ?? '' })} empty="Choose a channel" options={options} />
        <TextField label="Time zone" example="Asia/Bangkok" value={rule.zone} onChange={zone => update({ zone })} max={64} hint="Use an IANA time zone such as Asia/Bangkok or UTC." />
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-2 text-sm font-medium">Opening days</legend>
          {weekdays.map((label, day) => <label key={label} className="flex min-h-11 items-center gap-1 rounded-lg border border-white/10 px-2 text-sm">
            <input type="checkbox" checked={rule.days.includes(day)} onChange={event => update({
              days: event.target.checked ? [...rule.days, day] : rule.days.filter(item => item !== day),
            })} />{label}
          </label>)}
        </fieldset>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="grid gap-1 text-sm">Opening time<input className="field min-h-11 min-w-0 w-full" type="time" value={rule.opens} required onChange={event => update({ opens: event.target.value })} /></label>
          <label className="grid gap-1 text-sm">Closing time<input className="field min-h-11 min-w-0 w-full" type="time" value={rule.closes} required onChange={event => update({ closes: event.target.value })} /></label>
          <TextField label="Open channel name" example="🟢-open" value={rule.openName} onChange={openName => update({ openName })} max={80} />
          <TextField label="Closed channel name" example="🔴-closed" value={rule.closedName} onChange={closedName => update({ closedName })} max={80} />
        </div>
        <p className="muted text-sm">Use lowercase letters, digits and hyphens for channel names. A closing time earlier than opening means the shop closes the next day. Discord renames share a 10-minute cooldown.</p>
        {result && <Notice tone={result.tone}>{result.text}</Notice>}
        <div className="flex flex-wrap gap-2">
          <button className="button button-primary min-h-11" type="submit" disabled={busy || !rule.channelId || !rule.days.length || (rule.enabled && !available)}>{busy ? 'Saving…' : 'Save schedule'}</button>
          <button className="button min-h-11" type="button" onClick={() => setReload(value => value + 1)}>Refresh status</button>
        </div>
      </fieldset>
    </form>
  </div>
}
