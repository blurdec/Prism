'use client'

import { useState, type FormEvent } from 'react'
import { isUnicodeEmoji, toolLimits, type AutoDeleteSettings, type ReminderSettings, type StarboardSettings } from '@/lib/community/settings'
import { Checklist, LoadState, Notice, NumberField, SaveButton, SelectField, Stats, TextField, Toggle, channelLabel, dateFormat, errorText, newRequestId, send, shortId, useDashboardData, useModuleSave, type PickerChannel, type Result, EmptyState } from './form-kit'

export type ServerToolView = 'starboard' | 'scheduled' | 'auto-delete'

export function ServerToolsPanel({ guildId, view }: { guildId: string; view: ServerToolView }) {
  if (view === 'starboard') return <StarboardPanel guildId={guildId} />
  if (view === 'scheduled') return <ScheduledPanel guildId={guildId} />
  return <AutoDeletePanel guildId={guildId} />
}

const relayNote = 'The Member Worker relay is not configured, so this runs only after the worker is connected.'

// ---------- Starboard ----------

type StarLoaded = {
  settings: StarboardSettings; databaseAvailable: boolean; channels: PickerChannel[]; relayConfigured: boolean
  stats: { posts: number; lastActivity: string | null } | null; permissions: { readHistory: boolean }
}

function StarboardPanel({ guildId }: { guildId: string }) {
  const endpoint = '/api/dashboard/starboard'
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<StarLoaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<StarboardSettings | null>(null)
  const saver = useModuleSave<StarboardSettings>(endpoint, guildId, 'starboard', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<StarboardSettings>) => { saver.setResult(null); setDraft({ ...settings, ...value }) }
  const text = data.channels.filter(channel => channel.type === 0 || channel.type === 5)
  return <div className="min-w-0 space-y-6">
    {!data.relayConfigured && <Notice tone="warn">{relayNote}</Notice>}
    {!data.permissions.readHistory && <Notice tone="warn">Prism needs Read Message History to count reactions.</Notice>}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-4">
      <Toggle label="Turn on Starboard" checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint="Reactions from bots and from the message’s author do not count. Messages from age-restricted channels are posted only to an age-restricted starboard." />
      <SelectField label="Starboard channel" value={settings.channelId} empty="Choose a channel" onChange={channelId => update({ channelId })}
        options={text.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />
      <label className="grid gap-1 text-sm font-medium">Emoji
        <input className="field min-h-11 w-24" value={settings.emoji} maxLength={8} onChange={event => update({ emoji: event.target.value.trim() })} />
        <span className="muted text-xs font-normal">A standard emoji, such as ⭐.</span>
      </label>
      <NumberField label="Reactions needed" value={settings.threshold} range={toolLimits.starThreshold} onChange={threshold => update({ threshold })} />
      <Checklist legend="Channels that never reach the starboard" items={data.channels.filter(channel => channel.id !== settings.channelId).map(channel => ({ id: channel.id, label: channelLabel(channel) }))}
        selected={settings.ignoredChannelIds} limit={toolLimits.starIgnored} onChange={ignoredChannelIds => update({ ignoredChannelIds })} />
      {!isUnicodeEmoji(settings.emoji) && <Notice tone="warn">Use one standard emoji.</Notice>}
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.databaseAvailable || !isUnicodeEmoji(settings.emoji) || (settings.enabled && !settings.channelId)} />
    </form>
    {data.stats && <Stats items={[['Posts on the starboard', data.stats.posts], ['Last activity', data.stats.lastActivity ? dateFormat.format(new Date(data.stats.lastActivity)) : 'None yet']]} />}
  </div>
}

// ---------- Scheduled messages and reminders ----------

type Scheduled = { id: string; channelId: string; content: string; repeatHours: number; nextRunAt: string; status: string; lastMessageId: string | null }
type ScheduledLoaded = {
  reminders: ReminderSettings; databaseAvailable: boolean; messages: Scheduled[]; activeReminders: number
  channels: PickerChannel[]; relayConfigured: boolean; limit: number
}
const repeatLabels: Record<number, string> = { 0: 'Once', 24: 'Every day', 168: 'Every week' }
const statusLabels: Record<string, string> = { scheduled: 'Scheduled', sent: 'Sent', cancelled: 'Cancelled', failed: 'Failed' }

function localInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function ScheduledPanel({ guildId }: { guildId: string }) {
  const endpoint = '/api/dashboard/scheduled'
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<ScheduledLoaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<ReminderSettings | null>(null)
  const saver = useModuleSave<ReminderSettings>(endpoint, guildId, 'reminders', reminders => { if (data) setData({ ...data, reminders }); setDraft(null) })
  const [form, setForm] = useState({ channelId: '', content: '', runAt: '', repeatHours: 0, requestId: '' })
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const reminders = draft ?? data.reminders
  const runAt = form.runAt || localInput(new Date(Date.now() + 60 * 60_000))

  async function create(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const requestId = form.requestId || newRequestId()
    setForm({ ...form, requestId })
    setBusy(true)
    setResult(null)
    try {
      const body = await send<{ duplicate: boolean }>(endpoint, 'POST', guildId, {
        action: 'create', requestId, channelId: form.channelId, content: form.content, runAt: new Date(runAt).toISOString(), repeatHours: form.repeatHours,
      })
      setResult({ tone: 'ok', text: body.duplicate ? 'This message was already scheduled.' : 'Scheduled.' })
      setForm({ channelId: form.channelId, content: '', runAt: '', repeatHours: 0, requestId: '' })
      setReload(value => value + 1)
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm. Retry to schedule it once.') })
    } finally {
      setBusy(false)
    }
  }

  async function cancel(id: string) {
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, { action: 'cancel', id })
      setReload(value => value + 1)
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not cancel the message.') })
    }
  }

  const active = data.messages.filter(row => row.status === 'scheduled').length
  const channelName = (id: string) => data.channels.find(channel => channel.id === id)?.name ?? id
  return <div className="min-w-0 space-y-6">
    {!data.relayConfigured && <Notice tone="warn">{relayNote}</Notice>}
    <form onSubmit={create} className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="schedule-new">
      <h3 id="schedule-new" className="text-base font-semibold">Schedule a message <span className="muted text-sm font-normal">({active}/{data.limit})</span></h3>
      <SelectField label="Channel" value={form.channelId || null} empty="Choose a channel" onChange={channelId => setForm({ ...form, channelId: channelId ?? '', requestId: '' })}
        options={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />
      <TextField label="Message" example="Weekly reminder: the event starts Saturday at 8 PM." value={form.content} max={toolLimits.scheduledContent} multiline onChange={content => setForm({ ...form, content, requestId: '' })}
        hint="Mentions in scheduled messages do not ping anyone." />
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="grid gap-1 text-sm font-medium">Send at (your time)
          <input type="datetime-local" className="field min-h-11 w-full" required value={runAt} onChange={event => setForm({ ...form, runAt: event.target.value, requestId: '' })} />
        </label>
        <SelectField label="Repeat" value={String(form.repeatHours)} empty="Once" onChange={value => setForm({ ...form, repeatHours: Number(value ?? 0), requestId: '' })}
          options={[{ id: '24', label: 'Every day' }, { id: '168', label: 'Every week' }]} />
      </div>
      {result && <Notice tone={result.tone}>{result.text}</Notice>}
      <SaveButton busy={busy} label="Schedule" disabled={!data.databaseAvailable || !form.channelId || !form.content.trim() || active >= data.limit} />
    </form>
    <section className="grid gap-2" aria-labelledby="schedule-list">
      <h3 id="schedule-list" className="text-base font-semibold">Scheduled messages</h3>
      {data.messages.length === 0 ? <EmptyState title="Nothing scheduled" reason="No scheduled messages are waiting to be posted." action="Write a message above, pick a channel and a time, then schedule it." /> :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.messages.map(row => <li key={row.id} className="grid gap-2 px-3 py-2 text-sm sm:grid-cols-[1fr_auto] sm:items-center">
            <span className="min-w-0 break-words">#{channelName(row.channelId)} · {row.content.slice(0, 120)}
              <span className="muted block text-xs">{statusLabels[row.status]} · {repeatLabels[row.repeatHours]}{row.status === 'scheduled' ? ` · next ${dateFormat.format(new Date(row.nextRunAt))}` : ''}</span></span>
            {row.status === 'scheduled' && <button type="button" className="button min-h-11" onClick={() => cancel(row.id)}>Cancel</button>}
          </li>)}
        </ul>}
    </section>
    <form onSubmit={event => { event.preventDefault(); void saver.save(reminders) }} className="grid max-w-2xl gap-3" aria-labelledby="reminders">
      <h3 id="reminders" className="text-base font-semibold">Member reminders</h3>
      <Toggle label="Let members set reminders with /remind" checked={reminders.enabled} onChange={enabled => { saver.setResult(null); setDraft({ ...reminders, enabled }) }}
        hint={`Prism mentions the member in the same channel when the time comes. ${data.activeReminders} reminders are waiting.`} />
      <NumberField label="Reminders per member" value={reminders.maxPerMember} range={toolLimits.remindersPerMember} onChange={maxPerMember => { saver.setResult(null); setDraft({ ...reminders, maxPerMember }) }} />
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.databaseAvailable} />
    </form>
  </div>
}

// ---------- Auto delete and slowmode ----------

type Pair = { you: boolean; prism: boolean }
type DeleteChannel = PickerChannel & { slowmode: number; canSetSlowmode: boolean }
type DeleteLoaded = {
  settings: AutoDeleteSettings; databaseAvailable: boolean; relayConfigured: boolean; channels: DeleteChannel[]
  limits: { rules: number; minutes: [number, number] }; permissions: { manageMessages: Pair; manageChannels: Pair }
}

const duration = (seconds: number) => seconds === 0 ? 'Off' : seconds < 60 ? `${seconds}s` : seconds < 3600 ? `${seconds / 60}m` : `${seconds / 3600}h`

function AutoDeletePanel({ guildId }: { guildId: string }) {
  const endpoint = '/api/dashboard/auto-delete'
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<DeleteLoaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<AutoDeleteSettings | null>(null)
  const saver = useModuleSave<AutoDeleteSettings>(endpoint, guildId, 'autoDelete', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  const [slow, setSlow] = useState<{ channelId: string; seconds: number }>({ channelId: '', seconds: 0 })
  const [slowResult, setSlowResult] = useState<Result>(null)
  const [slowBusy, setSlowBusy] = useState(false)
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const rules = settings.rules
  const setRules = (next: AutoDeleteSettings['rules']) => { saver.setResult(null); setDraft({ rules: next }) }
  const canDelete = data.permissions.manageMessages.you && data.permissions.manageMessages.prism

  async function applySlowmode(event: FormEvent) {
    event.preventDefault()
    if (slowBusy || !data?.channels.some(channel => channel.id === slow.channelId && channel.canSetSlowmode)) return
    setSlowBusy(true)
    setSlowResult(null)
    try {
      await send(endpoint, 'POST', guildId, slow)
      setData({ ...data, channels: data.channels.map(channel => channel.id === slow.channelId ? { ...channel, slowmode: slow.seconds } : channel) })
      setSlowResult({ tone: 'ok', text: 'Slowmode updated.' })
    } catch (cause) {
      setSlowResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change.') })
    } finally {
      setSlowBusy(false)
    }
  }

  return <div className="min-w-0 space-y-6">
    {!data.relayConfigured && <Notice tone="warn">{relayNote}</Notice>}
    {!canDelete && <Notice tone="warn">Your account and Prism both need Manage Messages to auto delete messages.</Notice>}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-3">
      <h3 className="text-base font-semibold">Auto delete <span className="muted text-sm font-normal">({rules.length}/{data.limits.rules})</span></h3>
      <p className="muted text-sm">About once a minute Prism deletes messages older than the time you choose. Messages older than 14 days are removed a few at a time.</p>
      {rules.map((rule, index) => <div key={rule.id} className="grid gap-3 rounded-lg border border-white/10 p-3 sm:grid-cols-[1fr_10rem] sm:items-end">
        <SelectField label="Channel" value={rule.channelId} empty="Choose a channel" onChange={channelId => channelId && setRules(rules.map((item, position) => position === index ? { ...item, channelId } : item))}
          options={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel), disabled: rules.some((item, position) => position !== index && item.channelId === channel.id) }))} />
        <NumberField label="Delete after" value={rule.afterMinutes} range={data.limits.minutes} suffix="minutes" onChange={afterMinutes => setRules(rules.map((item, position) => position === index ? { ...item, afterMinutes } : item))} />
        <Toggle label="Keep pinned messages" checked={rule.keepPinned} onChange={keepPinned => setRules(rules.map((item, position) => position === index ? { ...item, keepPinned } : item))} />
        <button type="button" className="button min-h-11 w-fit" onClick={() => setRules(rules.filter((_, position) => position !== index))}>Remove</button>
      </div>)}
      {rules.length < data.limits.rules && <button type="button" className="button min-h-11 w-fit" onClick={() => {
        const channel = data.channels.find(item => !rules.some(rule => rule.channelId === item.id))
        if (channel) setRules([...rules, { id: shortId(), channelId: channel.id, afterMinutes: 60, keepPinned: true }])
      }}>Add channel</button>}
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.databaseAvailable || (rules.length > 0 && !canDelete)} />
    </form>
    <form onSubmit={applySlowmode} className="grid max-w-2xl gap-3 rounded-xl border border-white/10 p-4" aria-labelledby="slowmode">
      <h3 id="slowmode" className="text-base font-semibold">Slowmode</h3>
      <div className="grid gap-3 sm:grid-cols-[1fr_10rem]">
        <SelectField label="Channel" value={slow.channelId || null} empty="Choose a channel" onChange={channelId => {
          const channel = data.channels.find(item => item.id === channelId)
          setSlow({ channelId: channelId ?? '', seconds: channel?.slowmode ?? 0 })
        }} options={data.channels.filter(channel => channel.canSetSlowmode).map(channel => ({ id: channel.id, label: `${channelLabel(channel)} · ${duration(channel.slowmode)}` }))} />
        <NumberField label="Delay" value={slow.seconds} range={[0, 21600]} suffix="seconds" hint="0 turns slow mode off. 21,600 seconds is 6 hours."
          onChange={seconds => setSlow({ ...slow, seconds })} />
      </div>
      {slowResult && <Notice tone={slowResult.tone}>{slowResult.text}</Notice>}
      <SaveButton busy={slowBusy} label="Apply slowmode" disabled={!data.channels.some(channel => channel.id === slow.channelId && channel.canSetSlowmode)} />
    </form>
  </div>
}
