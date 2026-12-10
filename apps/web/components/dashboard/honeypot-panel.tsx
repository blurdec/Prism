'use client'

import { useState, type FormEvent } from 'react'
import type { HoneypotReport, HoneypotSettings } from '@/lib/community/honeypot'
import { dateFormat, errorText, LoadState, Notice, SelectField, send, Toggle, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/honeypot'

type Loaded = {
  visible: { id: string; name: string }[]
  privateAlerts: { id: string; name: string }[]
  settings: HoneypotReport
  relayConfigured: boolean
}

export function HoneypotPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [draft, setDraft] = useState<HoneypotSettings | null>(null)
  const [result, setResult] = useState<Result>(null)
  const [busy, setBusy] = useState(false)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const refresh = () => setReload(value => value + 1)
  if (!data || error) return <LoadState error={error} retry={refresh} />

  const settings = draft ?? data.settings
  const update = (patch: Partial<HoneypotSettings>) => { setDraft({ ...settings, ...patch }); setResult(null) }
  const options = (channels: Loaded['visible'], selected: string | null) => {
    const choices = channels.map(({ id, name }) => ({ id, label: '#' + name, disabled: false }))
    if (selected && !channels.some(channel => channel.id === selected))
      choices.push({ id: selected, label: 'Previously selected channel (unavailable)', disabled: true })
    return choices
  }
  const canEnable = settings.watchChannelId !== settings.alertChannelId
    && data.visible.some(channel => channel.id === settings.watchChannelId)
    && data.privateAlerts.some(channel => channel.id === settings.alertChannelId)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      const { enabled, watchChannelId, alertChannelId } = settings
      const duplicate = watchChannelId !== null && watchChannelId === alertChannelId
      if (enabled && !canEnable) throw new Error('Choose two different eligible channels.')
      await send(endpoint, 'POST', guildId, {
        enabled, watchChannelId, alertChannelId: duplicate ? null : alertChannelId,
      })
      if (duplicate) setDraft({ enabled, watchChannelId, alertChannelId: null })
      setResult({ tone: 'ok', text: 'Honeypot settings saved.' })
      refresh()
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save honeypot settings.') })
    } finally {
      setBusy(false)
    }
  }

  return <div className="grid min-w-0 gap-4">
    {!data.relayConfigured && <Notice tone="warn">Prism can’t see messages in the watched channel right now. Ask Prism support to check the connection before relying on alerts.</Notice>}
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    {data.settings.lastError && <Notice tone="warn">{data.settings.lastError}</Notice>}
    {data.settings.lastAlertAt && <p className="muted text-sm">
      Last alert delivered <time dateTime={data.settings.lastAlertAt}>{dateFormat.format(new Date(data.settings.lastAlertAt))}</time>.
    </p>}
    <p className="muted text-sm">Choose a text channel that members are not meant to post in. Up to one alert per minute links staff to a message for review. Prism skips posts from bots and does not copy message text or take moderation action.</p>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="grid min-w-0 max-w-2xl gap-4">
        <Toggle label="Enable honeypot alerts" checked={settings.enabled} onChange={enabled => update({ enabled })} />
        <SelectField label="Watched channel" value={settings.watchChannelId} onChange={watchChannelId => update({ watchChannelId })}
          empty="Choose a channel" options={options(data.visible, settings.watchChannelId)} />
        <SelectField label="Staff alert channel" value={settings.alertChannelId} onChange={alertChannelId => update({ alertChannelId })}
          empty="Choose a private channel" options={options(data.privateAlerts, settings.alertChannelId)}
          hint="Only channels hidden from @everyone are available. Give Prism View Channel and Send Messages there." />
        <div className="flex flex-wrap gap-2">
          <button className="button button-primary min-h-11" type="submit" disabled={busy || (settings.enabled && !canEnable)}>{busy ? 'Saving…' : 'Save settings'}</button>
          <button className="button min-h-11" type="button" onClick={refresh}>Refresh status</button>
        </div>
      </fieldset>
    </form>
  </div>
}
