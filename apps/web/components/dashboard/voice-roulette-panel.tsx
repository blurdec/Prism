'use client'

import { useState, type FormEvent } from 'react'
import { defaultVoiceRoulettePanel, type VoiceRoulettePanel } from '@/lib/discord/voice-roulette'
import { LoadState, Notice, SelectField, TextField, errorText, send, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/voice-roulette'
type Loaded = { channels: { id: string; name: string }[] }

/** Posts the random voice room panel (random room, a room with people, an empty room, leave). */
export function VoiceRoulettePanelEditor({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const [panel, setPanel] = useState<VoiceRoulettePanel>(defaultVoiceRoulettePanel)
  const [channelId, setChannelId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result>(null)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const update = (patch: Partial<VoiceRoulettePanel>) => { setPanel({ ...panel, ...patch }); setResult(null) }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, { ...panel, channelId })
      setResult({ tone: 'ok', text: 'Panel posted.' })
    } catch (error) {
      setResult({ tone: 'error', text: errorText(error, 'Could not post the panel.') })
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit} className="grid min-w-0 max-w-2xl gap-4">
    <Notice>Buttons move the member who presses them, so they must already be in a voice channel. Prism needs Move Members, and the Music Worker must be running.</Notice>
    <fieldset disabled={busy} className="grid gap-4">
      <SelectField label="Channel" value={channelId} empty="Choose a channel" onChange={setChannelId}
        options={data.channels.map(channel => ({ id: channel.id, label: '#' + channel.name }))} />
      <TextField label="Title" example="ระบบกดสุ่มลงห้องเสียง" value={panel.title} max={100} required={false} onChange={title => update({ title })} />
      <TextField label="Message" value={panel.message} max={1000} multiline rows={6} onChange={message => update({ message })} />
      <label className="flex items-center gap-3 text-sm">Accent colour
        <input type="color" value={panel.color} onChange={event => update({ color: event.target.value })} />
      </label>
      <TextField label="Banner image URL (optional)" example="https://example.com/banner.png" value={panel.image} max={500} required={false} onChange={image => update({ image })} />
      <button type="submit" className="button button-primary min-h-11 w-fit" disabled={!channelId}>{busy ? 'Posting…' : 'Post panel'}</button>
    </fieldset>
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
  </form>
}
