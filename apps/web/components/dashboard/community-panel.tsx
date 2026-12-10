'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { useState, type FormEvent } from 'react'
import { postLimits } from '@/lib/community/settings'
import { LoadState, Notice, NumberField, SelectField, TextField, Toggle, channelLabel, dateFormat, errorText, newRequestId, send, useDashboardData, type PickerChannel, type Result, EmptyState } from './form-kit'

export type CommunityView = 'events' | 'polls' | 'giveaways'
type Pair = { you: boolean; prism: boolean }
type Giveaway = { id: string; prize: string; winners: number; endsAt: string; status: 'running' | 'ended' | 'cancelled'; winnerIds: string[]; entries: number; channelId: string }
type Loaded = {
  channels: PickerChannel[]; voiceChannels: PickerChannel[]; roles: { id: string; name: string }[]
  permissions: { events: Pair; polls: Pair; giveaways: Pair }
  events: { id: string; name: string; startsAt: string; status: number; interested: number | null; location: string | null; channelId: string | null }[] | null
  giveaways: Giveaway[] | null
  polls: { id: string; question: string; channelId: string; messageId: string; createdAt: string }[] | null
}

const endpoint = '/api/dashboard/community'
const eventStatus: Record<number, string> = { 1: 'Scheduled', 2: 'Live', 3: 'Completed', 4: 'Cancelled' }

function missing(pair: Pair, permission: string) {
  if (pair.you && pair.prism) return null
  return `${[!pair.you && 'Your account', !pair.prism && 'Prism'].filter(Boolean).join(' and ')} need${pair.you || pair.prism ? 's' : ''} ${permission}.`
}

// datetime-local value for a time `minutes` from now, in the browser's time zone.
function localInput(minutes: number) {
  const date = new Date(Date.now() + minutes * 60_000)
  date.setSeconds(0, 0)
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16)
}

export function CommunityPanel({ guildId, view }: { guildId: string; view: CommunityView }) {
  const thai = useLocale() === 'th'
  const [reload, setReload] = useState(0)
  const { data, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  // One request id per draft: a retry of the same draft is recognised as a duplicate, a new draft gets a new id.
  const [requestId, setRequestId] = useState(newRequestId)
  const [poll, setPoll] = useState({ channelId: null as string | null, question: '', answers: ['', ''], hours: 24, multiselect: false })
  const [event, setEvent] = useState({ name: '', description: '', place: 'location' as 'location' | 'channel', location: '', channelId: null as string | null, startsAt: localInput(60), endsAt: localInput(120) })
  const [giveaway, setGiveaway] = useState({ channelId: null as string | null, prize: '', winners: 1, minutes: 1440, requiredRoleId: null as string | null })

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  async function run(changes: unknown, success: string) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      const response = await send<{ giveaway?: { announcementPosted?: boolean } }>(endpoint, 'POST', guildId, changes)
      setResult(response.giveaway?.announcementPosted === false
        ? { tone: 'warn', text: thai ? 'บันทึกผู้ชนะแล้ว แต่ส่งข้อความประกาศไม่สำเร็จ' : 'Winners were saved, but Discord did not accept the announcement.' }
        : { tone: 'ok', text: success })
      setRequestId(newRequestId())
      setReload(value => value + 1)
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change. Refresh before retrying.') })
    } finally {
      setBusy(false)
    }
  }

  const textChannels = data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))
  const feedback = result && <Notice tone={result.tone}>{result.text}</Notice>

  if (view === 'polls') {
    const blocked = missing(data.permissions.polls, 'Create Polls')
    const submit = (form: FormEvent) => { form.preventDefault(); void run({ kind: 'poll', requestId, channelId: poll.channelId, question: poll.question,
      answers: poll.answers.map(answer => answer.trim()), hours: poll.hours, multiselect: poll.multiselect }, 'The poll was posted.') }
    return <div className="min-w-0 space-y-6">
      {blocked && <Notice tone="warn">{blocked}</Notice>}
      <form onSubmit={submit} className="grid max-w-2xl gap-4">
        <SelectField label="Channel" value={poll.channelId} empty="Choose a channel" options={textChannels} onChange={channelId => setPoll({ ...poll, channelId })} />
        <TextField label="Question" example="Which game night should we hold next?" value={poll.question} max={postLimits.question} onChange={question => setPoll({ ...poll, question })} />
        <fieldset className="grid gap-2"><legend className="text-sm font-medium">Answers ({poll.answers.length}/{postLimits.answers[1]})</legend>
          {poll.answers.map((answer, index) => <div key={index} className="flex gap-2">
            <input className="field min-h-11 min-w-0 flex-1" value={answer} maxLength={postLimits.answer} required aria-label={`Answer ${index + 1}`}
              onChange={change => setPoll({ ...poll, answers: poll.answers.map((item, position) => position === index ? change.target.value : item) })} />
            {poll.answers.length > 2 && <button type="button" className="button min-h-11" onClick={() => setPoll({ ...poll, answers: poll.answers.filter((_, position) => position !== index) })}>Remove</button>}
          </div>)}
          {poll.answers.length < postLimits.answers[1] && <button type="button" className="button min-h-11 w-fit" onClick={() => setPoll({ ...poll, answers: [...poll.answers, ''] })}>Add answer</button>}
        </fieldset>
        <NumberField label="Open for" value={poll.hours} range={postLimits.pollHours} suffix="hours" hint="768 hours is 32 days, Discord’s maximum." onChange={hours => setPoll({ ...poll, hours })} />
        <Toggle label="Allow more than one answer" checked={poll.multiselect} onChange={multiselect => setPoll({ ...poll, multiselect })} />
        <p className="muted text-xs">Polls use Discord’s native poll, so each member can vote once and change their vote until it closes.</p>
        {feedback}
        <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !!blocked}>{busy ? 'Posting…' : 'Post poll'}</button>
      </form>
      <section className="grid gap-2"><h3 className="text-base font-semibold">Recent polls</h3>
        {!data.polls?.length ? (data.polls ? <EmptyState title="No polls yet" reason="No poll has been posted from the dashboard." action="Fill in the form above to post your first poll." /> : <Notice tone="warn">Poll history couldn’t be loaded right now. Reload the page to try again.</Notice>) :
          <ul className="divide-y divide-white/10 rounded-lg border border-white/10">{data.polls.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
            <a className="min-w-0 break-words underline" href={`https://discord.com/channels/${guildId}/${item.channelId}/${item.messageId}`} target="_blank" rel="noopener noreferrer">{item.question}</a>
            <time className="muted text-xs" dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
          </li>)}</ul>}
      </section>
    </div>
  }

  if (view === 'events') {
    const blocked = missing(data.permissions.events, 'Create Events or Manage Events')
    const submit = (form: FormEvent) => {
      form.preventDefault()
      const location = event.place === 'location'
      void run({ kind: 'event', requestId, name: event.name, description: event.description, location: location ? event.location : null,
        channelId: location ? null : event.channelId, startsAt: new Date(event.startsAt).toISOString(),
        endsAt: event.endsAt ? new Date(event.endsAt).toISOString() : null }, 'The event was created in Discord.')
    }
    return <div className="min-w-0 space-y-6">
      {blocked && <Notice tone="warn">{blocked}</Notice>}
      <form onSubmit={submit} className="grid max-w-2xl gap-4">
        <TextField label="Event name" example="Friday movie night" value={event.name} max={postLimits.eventName} onChange={name => setEvent({ ...event, name })} />
        <TextField label="Description" example="We’ll vote on the film at 8 PM." value={event.description} max={postLimits.eventDescription} multiline required={false} onChange={description => setEvent({ ...event, description })} />
        <fieldset className="flex flex-wrap gap-4"><legend className="mb-1 text-sm font-medium">Where</legend>
          {(['location', 'channel'] as const).map(place => <label key={place} className="flex min-h-11 items-center gap-2 text-sm">
            <input type="radio" name="place" checked={event.place === place} onChange={() => setEvent({ ...event, place })} />{place === 'location' ? 'A place or link' : 'A voice or stage channel'}
          </label>)}
        </fieldset>
        {event.place === 'location'
          ? <TextField label="Location" example="Siam Paragon, 4th floor" hint="A place or link outside Discord." value={event.location} max={postLimits.location} onChange={location => setEvent({ ...event, location })} />
          : <SelectField label="Channel" value={event.channelId} empty="Choose a voice or stage channel" onChange={channelId => setEvent({ ...event, channelId })}
            options={data.voiceChannels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-1 text-sm font-medium">Starts<input type="datetime-local" className="field min-h-11 w-full" required value={event.startsAt} onChange={change => setEvent({ ...event, startsAt: change.target.value })} /></label>
          <label className="grid gap-1 text-sm font-medium">Ends{event.place === 'channel' && ' (optional)'}<input type="datetime-local" className="field min-h-11 w-full" required={event.place === 'location'} value={event.endsAt} onChange={change => setEvent({ ...event, endsAt: change.target.value })} /></label>
        </div>
        <p className="muted text-xs">Times use your browser’s time zone. Members see the event in Discord’s Events list and can mark themselves interested.</p>
        {feedback}
        <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !!blocked}>{busy ? 'Creating…' : 'Create event'}</button>
      </form>
      <section className="grid gap-2"><h3 className="text-base font-semibold">Upcoming and live events</h3>
        {!data.events?.length ? <p className="muted text-sm">{data.events ? 'No scheduled events in this server.' : 'Discord did not return the event list.'}</p> :
          <ul className="divide-y divide-white/10 rounded-lg border border-white/10">{data.events.map(item => <li key={item.id} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
            <span className="min-w-0 break-words">{item.name}<span className="muted block text-xs">{eventStatus[item.status] ?? 'Unknown'} · {item.location ?? (item.channelId ? 'Voice channel' : '')}{item.interested !== null && ` · ${item.interested} interested`}</span></span>
            <time className="muted text-xs" dateTime={item.startsAt}>{item.startsAt && dateFormat.format(new Date(item.startsAt))}</time>
          </li>)}</ul>}
      </section>
    </div>
  }

  const blocked = missing(data.permissions.giveaways, 'Manage Server (you) and Send Messages (Prism)')
  const submit = (form: FormEvent) => { form.preventDefault(); void run({ kind: 'giveaway', requestId, ...giveaway }, 'The giveaway was posted.') }
  const act = (kind: 'giveaway-end' | 'giveaway-reroll' | 'giveaway-cancel', id: string) => {
    if (kind === 'giveaway-cancel' && !window.confirm('Cancel this giveaway? Entries are kept but no winner is drawn.')) return
    void run({ kind, giveawayId: id }, kind === 'giveaway-cancel' ? 'The giveaway was cancelled.' : 'Winners were drawn and announced.')
  }
  return <div className="min-w-0 space-y-6">
    {blocked && <Notice tone="warn">{blocked}</Notice>}
    <form onSubmit={submit} className="grid max-w-2xl gap-4">
      <SelectField label="Channel" value={giveaway.channelId} empty="Choose a channel" options={textChannels} onChange={channelId => setGiveaway({ ...giveaway, channelId })} />
      <TextField label="Prize" example="Discord Nitro (1 month)" value={giveaway.prize} max={postLimits.prize} onChange={prize => setGiveaway({ ...giveaway, prize })} />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Winners" value={giveaway.winners} range={postLimits.winners}  onChange={winners => setGiveaway({ ...giveaway, winners })} />
        <NumberField label="Runs for" value={giveaway.minutes} range={postLimits.giveawayMinutes} suffix="minutes" hint="1440 minutes is one day; up to 30 days." onChange={minutes => setGiveaway({ ...giveaway, minutes })} />
      </div>
      <SelectField label="Required role (optional)" value={giveaway.requiredRoleId} empty="Anyone can enter" onChange={requiredRoleId => setGiveaway({ ...giveaway, requiredRoleId })}
        options={data.roles.map(role => ({ id: role.id, label: role.name }))} />
      <p className="muted text-xs">Each member can enter once. Winners are drawn automatically within a few minutes of the end time, or right away with End now below. Each draw happens only once.</p>
      {feedback}
      <button type="submit" className="button button-primary min-h-11 w-fit" disabled={busy || !!blocked}>{busy ? 'Posting…' : 'Start giveaway'}</button>
    </form>
    <section className="grid gap-2"><h3 className="text-base font-semibold">{thai ? 'กิฟอะเวย์' : 'Giveaways'}</h3>
      <p className="muted text-sm">{thai ? 'ใช้หมายเลข # ของรายการกับ /giveaway end หรือ /giveaway reroll ใน Discord' : 'Use the giveaway number with /giveaway end or /giveaway reroll in Discord.'}</p>
      {!data.giveaways?.length ? (data.giveaways ? <EmptyState title="No giveaways yet" reason="No giveaway has been started from the dashboard." action="Choose a channel and a prize above to start one." /> : <Notice tone="warn">Giveaways couldn’t be loaded right now. Reload the page to try again.</Notice>) :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">{data.giveaways.map(item => <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm">
          <span className="min-w-0 break-words">{item.prize}<span className="muted block text-xs">
            {item.status === 'running' ? `Ends ${dateFormat.format(new Date(item.endsAt))}` : item.status === 'cancelled' ? 'Cancelled' : `Ended · ${item.winnerIds.length} winner${item.winnerIds.length === 1 ? '' : 's'}`}
            {' · #'}{item.id}{' · '}{item.entries} {item.entries === 1 ? 'entry' : 'entries'}</span></span>
          <span className="flex flex-wrap gap-2">
            {item.status === 'running' && <>
              <button type="button" className="button min-h-11" disabled={busy} onClick={() => act('giveaway-end', item.id)}>End now</button>
              <button type="button" className="button min-h-11" disabled={busy} onClick={() => act('giveaway-cancel', item.id)}>Cancel</button>
            </>}
            {item.status === 'ended' && <button type="button" className="button min-h-11" disabled={busy} onClick={() => act('giveaway-reroll', item.id)}>Reroll</button>}
          </span>
        </li>)}</ul>}
    </section>
  </div>
}
