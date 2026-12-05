'use client'

import { useState, type FormEvent } from 'react'
import { maxFaqAnswer, maxFaqEntries, maxFaqQuestion, type FaqEntry, type PublishedFaq } from '@/lib/community/faq'
import { errorText, LoadState, Notice, SelectField, send, TextField, useDashboardData } from './form-kit'

const endpoint = '/api/dashboard/faq'
type LoadedFaq = { channels: { id: string; name: string }[]; panel: PublishedFaq | null }
const blank = () => ({ id: crypto.randomUUID(), question: '', answer: '' })

export function FaqPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, error } = useDashboardData<LoadedFaq>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  if (data.channels.length === 0) return <Notice tone="warn">No channels are available. You and Prism both need View Channel and Send Messages.</Notice>
  return <FaqEditor guildId={guildId} data={data} />
}

function FaqEditor({ guildId, data }: { guildId: string; data: LoadedFaq }) {
  const [channelId, setChannel] = useState<string | null>(data.panel?.channelId ?? null)
  const [entries, setEntries] = useState(() => data.panel?.entries.map((entry, index) => ({ ...entry, id: 'saved-' + index }))
    ?? [{ id: 'first', question: '', answer: '' }])
  const [published, setPublished] = useState(data.panel)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')

  function edit(id: string, patch: Partial<FaqEntry>) {
    setEntries(current => current.map(entry => entry.id === id ? { ...entry, ...patch } : entry))
  }

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!channelId || saving) return
    setSaving(true)
    setFailure('')
    setNotice('')
    try {
      const result = await send<{ panel: PublishedFaq; moved: boolean }>(endpoint, 'POST', guildId, {
        channelId, entries: entries.map(({ question, answer }) => ({ question, answer })),
      })
      setPublished(result.panel)
      setNotice(result.moved ? 'Published in the new channel. The previous post remains in its original channel.' : 'Published to Discord.')
    } catch (cause) {
      setFailure(errorText(cause, 'Could not publish the FAQ.'))
    } finally {
      setSaving(false)
    }
  }

  return <form onSubmit={publish} className="grid min-w-0 gap-4">
    {failure && <Notice tone="error">{failure}</Notice>}
    {notice && <Notice tone="ok">{notice}</Notice>}
    <fieldset disabled={saving} className="grid min-w-0 gap-3">
      <SelectField label="Discord channel" value={channelId} onChange={setChannel} empty="Choose a channel"
        options={data.channels.map(channel => ({ id: channel.id, label: channel.name }))} />
      {published && channelId && channelId !== published.channelId && <Notice tone="warn">
        Publishing in a different channel creates a new post. The old FAQ remains in its original channel.
      </Notice>}
      {entries.map((entry, index) => <div key={entry.id} className="grid min-w-0 gap-2 rounded-xl border border-white/10 p-3">
        <TextField label={'Question ' + (index + 1)} example="How do I get the Member role?" value={entry.question} max={maxFaqQuestion}
          onChange={question => edit(entry.id, { question })} />
        <TextField label={'Answer ' + (index + 1)} example="React with ✅ in #rules and the role is added in a few seconds." value={entry.answer} max={maxFaqAnswer} multiline
          onChange={answer => edit(entry.id, { answer })} />
        {entries.length > 1 && <button type="button" className="button min-h-11 w-fit" aria-label={'Remove question ' + (index + 1)}
          onClick={() => setEntries(current => current.filter(item => item.id !== entry.id))}>Remove question</button>}
      </div>)}
      <div className="flex flex-wrap gap-2">
        <button type="button" className="button min-h-11" disabled={entries.length >= maxFaqEntries}
          onClick={() => setEntries(current => [...current, blank()])}>Add question</button>
        <button type="submit" className="button button-primary min-h-11" disabled={!channelId}>
          {saving ? 'Publishing…' : published?.channelId === channelId ? 'Update FAQ' : 'Publish FAQ'}
        </button>
        {published && <a className="button min-h-11" target="_blank" rel="noopener noreferrer"
          href={`https://discord.com/channels/${guildId}/${published.channelId}/${published.messageId}`}>Open in Discord</a>}
      </div>
    </fieldset>
  </form>
}
