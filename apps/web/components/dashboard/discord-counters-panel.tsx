'use client'

import { useState, type FormEvent } from 'react'
import {
  counterChannelName, counterMetricLabels, counterMetrics, parseDiscordCounter, type CounterMetric, type DiscordCounterRule, type DiscordCounterView,
} from '@/lib/community/discord-counters'
import { dateFormat, errorText, LoadState, Notice, SelectField, send, TextField, Toggle, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/discord-counters'
type Loaded = {
  channels: { id: string; name: string }[]
  counters: DiscordCounterView[]
  shopChannelId: string | null
  relayConfigured: boolean
}

export function DiscordCountersPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const refresh = () => setReload(value => value + 1)
  if (!data || error) return <LoadState error={error} retry={refresh} />

  return <div className="grid min-w-0 gap-4">
    {!data.relayConfigured && <Notice tone="warn">The Member Worker relay is unconfigured. Saved counters start updating when the worker connects.</Notice>}
    <p className="muted text-sm">Prism checks each counter about every 10 minutes and renames its channel only when the name changes. Member counts come from Discord’s estimate. Channel totals exclude categories and threads. Role totals exclude @everyone.</p>
    <div className="grid min-w-0 gap-4">
      {counterMetrics.map(metric => <CounterForm key={metric} guildId={guildId} data={data} metric={metric} refresh={refresh} />)}
    </div>
    <button className="button min-h-11 w-fit" type="button" onClick={refresh}>Refresh counters</button>
  </div>
}

function CounterForm({ guildId, data, metric, refresh }: { guildId: string; data: Loaded; metric: CounterMetric; refresh: () => void }) {
  const stored = data.counters.find(counter => counter.metric === metric)
  const [draft, setDraft] = useState<DiscordCounterRule | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const rule = draft ?? {
    metric, channelId: stored?.channelId ?? '', prefix: stored?.prefix ?? metric, enabled: stored?.enabled ?? false,
  }

  const update = (patch: Partial<DiscordCounterRule>) => { setDraft({ ...rule, ...patch }); setResult(null) }
  const claimed = new Set(data.counters.filter(counter => counter.enabled && counter.metric !== metric).map(counter => counter.channelId))
  if (data.shopChannelId) claimed.add(data.shopChannelId)
  const channels = data.channels.map(channel => ({
    id: channel.id, label: channel.name + (claimed.has(channel.id) ? ' (used by another automation)' : ''), disabled: claimed.has(channel.id),
  }))
  if (rule.channelId && !channels.some(channel => channel.id === rule.channelId)) {
    channels.push({ id: rule.channelId, label: 'Previously selected channel (unavailable)', disabled: true })
  }
  const valid = parseDiscordCounter(rule)
  const canSave = valid && (!rule.enabled || channels.some(channel => channel.id === rule.channelId && !channel.disabled))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!canSave || busy) return
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, rule)
      setResult({ tone: 'ok', text: rule.enabled ? 'Counter saved.' : 'Counter paused. The channel keeps its existing name.' })
      refresh()
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save the counter.') })
    } finally {
      setBusy(false)
    }
  }

  return <form className="min-w-0 rounded-lg border border-white/10 p-3 sm:p-4" onSubmit={submit}>
    <fieldset className="grid min-w-0 gap-3" disabled={busy}>
      <legend className="mb-2 text-base font-semibold">{counterMetricLabels[metric]}</legend>
      <Toggle label="Enable channel counter" checked={rule.enabled} onChange={enabled => update({ enabled })} />
      <div className="grid min-w-0 gap-3 sm:grid-cols-2">
        <SelectField label="Counter channel" value={rule.channelId || null} onChange={channelId => update({ channelId: channelId ?? '' })} empty="Choose a channel" options={channels} />
        <TextField label="Name prefix" example="members" value={rule.prefix} onChange={prefix => update({ prefix })} max={40} hint="Use lowercase letters, digits and hyphens. Begin and end with a letter or digit." />
      </div>
      {valid && <p className="muted break-words text-xs">Channel name: <code>{stored?.lastCount == null ? rule.prefix + '-COUNT' : counterChannelName(rule.prefix, stored.lastCount)}</code></p>}
      {stored?.issue && <Notice tone="warn">{stored.issue}</Notice>}
      {stored && stored.lastCount !== null && <p className="muted text-sm">Last confirmed count: {stored.lastCount.toLocaleString('en')}{stored.checkedAt ? ` · Checked ${dateFormat.format(new Date(stored.checkedAt))}` : ''}</p>}
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <button className="button button-primary min-h-11 w-fit" type="submit" disabled={!canSave || busy}>{busy ? 'Saving…' : 'Save counter'}</button>
    </fieldset>
  </form>
}
