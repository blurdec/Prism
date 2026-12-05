'use client'

import { useState, type FormEvent } from 'react'
import { maxSuggestionReview, suggestionStates, suggestionStatusText, type Suggestion, type SuggestionPanel, type SuggestionState } from '@/lib/community/suggestions'
import { dateFormat, errorText, LoadState, Notice, SelectField, send, TextField, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/suggestions'
type Loaded = { panel: SuggestionPanel | null; channels: { id: string; name: string }[]; entries: Suggestion[]; hasMore: boolean }

export function SuggestionsPanel({ guildId }: { guildId: string }) {
  const [status, setStatus] = useState<SuggestionState>('pending')
  const [page, setPage] = useState(1)

  return <div className="grid min-w-0 gap-4">
    <div className="flex flex-wrap gap-2" aria-label="Suggestion status">
      {suggestionStates.map(item => <button type="button" key={item} className="button min-h-11" aria-pressed={status === item}
        onClick={() => { setStatus(item); setPage(1) }}>{suggestionStatusText[item]}</button>)}
    </div>
    <SuggestionQueue key={status + ':' + page} guildId={guildId} status={status} page={page} setPage={setPage} />
  </div>
}

function SuggestionQueue({ guildId, status, page, setPage }: { guildId: string; status: SuggestionState; page: number; setPage: (page: number) => void }) {
  const [reload, setReload] = useState(0)
  const [channelId, setChannelId] = useState<string | null>(null)
  const [reviewId, setReviewId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const { data, setData, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId, status, page: String(page) }), reload)
  const refresh = () => setReload(value => value + 1)

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const channel = channelId ?? data?.panel?.channelId
    if (!channel || busy) return
    setBusy(true)
    setResult(null)
    try {
      const outcome = await send<{ panel: SuggestionPanel; moved: boolean }>(endpoint, 'POST', guildId, { action: 'publish', channelId: channel })
      setData(current => current && { ...current, panel: outcome.panel })
      setResult({ tone: 'ok', text: outcome.moved ? 'Panel moved. Use the current panel in the new channel.' : 'Suggestion panel published.' })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not publish the panel.') })
    } finally { setBusy(false) }
  }

  async function review(id: string, decision: 'accepted' | 'rejected') {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, { action: 'review', id, status: decision, note })
      setResult({ tone: 'ok', text: 'Decision saved. The member can see it in Discord under My suggestions.' })
      setReviewId(null)
      setNote('')
      refresh()
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save the decision.') })
      refresh()
    } finally { setBusy(false) }
  }

  if (!data || error) return <LoadState error={error} retry={refresh} />

  const currentChannel = channelId ?? data.panel?.channelId ?? null
  return <div className="grid min-w-0 gap-5">
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <form onSubmit={publish} className="grid min-w-0 max-w-2xl gap-3">
      <h3 className="font-semibold">Discord suggestion panel</h3>
      <p className="muted text-sm">Members submit ideas privately and look up decisions using the same panel.</p>
      <SelectField label="Panel channel" value={currentChannel} onChange={id => setChannelId(id ?? '')}
        options={data.channels.map(channel => ({ id: channel.id, label: channel.name }))} empty="Choose a channel" />
      {!data.channels.length && <Notice>No channels are available. You and Prism both need View Channel and Send Messages.</Notice>}
      <div className="flex flex-wrap gap-2">
        <button className="button button-primary min-h-11" type="submit" disabled={busy || !currentChannel}>Publish panel</button>
        {data.panel && <a href={`https://discord.com/channels/${guildId}/${data.panel.channelId}/${data.panel.messageId}`}
          className="button min-h-11" target="_blank" rel="noopener noreferrer">Open Discord panel</a>}
      </div>
    </form>
    <section className="grid min-w-0 gap-3" aria-label="Suggestion queue">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-semibold">{suggestionStatusText[status]}</h3>
        <button className="button min-h-11" type="button" disabled={busy} onClick={refresh}>Refresh queue</button>
      </div>
      {data.entries.length === 0 ? <Notice>No suggestions in this view.</Notice> :
        <ul className="grid gap-3">{data.entries.map(entry => <li key={entry.id} className="grid min-w-0 gap-3 rounded-lg border border-white/10 p-3">
          <p className="muted break-words text-xs">Member {entry.memberId} · {dateFormat.format(new Date(entry.createdAt))}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{entry.content}</p>
          {entry.note && <p className="muted whitespace-pre-wrap break-words text-sm">{entry.note}</p>}
          {entry.status === 'pending' && (reviewId === entry.id ? <div className="grid gap-2">
            <TextField label="Note for the member" example="Thanks! We’ll add this next week." value={note} onChange={setNote} max={maxSuggestionReview} required={false} multiline />
            <div className="flex flex-wrap gap-2">
              <button className="button min-h-11" type="button" disabled={busy} onClick={() => void review(entry.id, 'accepted')}>Accept</button>
              <button className="button min-h-11" type="button" disabled={busy} onClick={() => void review(entry.id, 'rejected')}>Decline</button>
              <button className="button min-h-11" type="button" disabled={busy} onClick={() => setReviewId(null)}>Cancel review</button>
            </div>
          </div> : <button className="button min-h-11 w-fit" type="button" disabled={busy} onClick={() => { setReviewId(entry.id); setNote('') }}>Review suggestion</button>)}
        </li>)}</ul>}
      {(page > 1 || data.hasMore) && <nav className="flex flex-wrap items-center gap-2" aria-label="Suggestion queue pages">
        <button className="button min-h-11" type="button" disabled={busy || page === 1} onClick={() => setPage(page - 1)}>Previous</button>
        <span className="muted text-sm">Page {page}</span>
        <button className="button min-h-11" type="button" disabled={busy || !data.hasMore || page === 40} onClick={() => setPage(page + 1)}>Next</button>
      </nav>}
    </section>
  </div>
}
