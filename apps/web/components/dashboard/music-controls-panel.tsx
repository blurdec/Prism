'use client'

import { useState } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import Link from '@/components/i18n/link'
import { playlistLimits, type MusicSnapshot, type Playlist } from '@/lib/music/dashboard'
import { EmptyState, LoadState, Notice, TextField, errorText, send, useDashboardData, type Result } from './form-kit'

type Loaded = { enabled: boolean; playlists: Playlist[]; databaseAvailable: boolean }
const endpoint = '/api/dashboard/music'
type Control = 'queue' | 'skip' | 'pause' | 'resume' | 'stop' | 'shuffle' | 'clear'
const controls: [Control, string][] = [['pause', 'Pause'], ['resume', 'Resume'], ['skip', 'Skip'], ['shuffle', 'Shuffle'], ['clear', 'Clear queue'], ['stop', 'Stop']]

export function MusicControlsPanel({ guildId, settingsHref }: { guildId: string; settingsHref: string }) {
  const thai = useLocale() === 'th'
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [snapshot, setSnapshot] = useState<MusicSnapshot | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [result, setResult] = useState<Result>(null)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<{ id: string | null; name: string; tracks: string } | null>(null)

  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  async function run(label: string, changes: Record<string, unknown>) {
    if (busy) return
    setBusy(label)
    setResult(null)
    try {
      const body = await send<{ snapshot: MusicSnapshot }>(endpoint, 'POST', guildId, { kind: 'control', ...changes })
      setSnapshot(body.snapshot)
      setResult({ tone: 'ok', text: body.snapshot.message })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'The music request did not finish.') })
    } finally { setBusy(null) }
  }

  async function savePlaylists(changes: Record<string, unknown>, done: string) {
    if (busy || !data) return
    setBusy('playlist')
    setResult(null)
    try {
      const body = await send<{ playlists: Playlist[] }>(endpoint, 'POST', guildId, changes)
      setData({ ...data, playlists: body.playlists })
      setDraft(null)
      setResult({ tone: 'ok', text: done })
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not save the playlist.') })
    } finally { setBusy(null) }
  }

  const tracks = draft ? draft.tracks.split('\n').map(line => line.trim()).filter(Boolean) : []
  const off = !data.enabled || !data.databaseAvailable
  return <div className="grid min-w-0 gap-6">
    {!data.enabled && <Notice tone="warn">Music is off. Turn it on in <Link href={settingsHref} className="underline">Music settings</Link> to use the queue controls.</Notice>}
    {!data.databaseAvailable && <Notice tone="warn">Queue controls and playlists are unavailable right now. You can still play music in Discord with /play.</Notice>}
    <section className="grid min-w-0 max-w-3xl gap-3" aria-labelledby="music-queue">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="music-queue" className="text-base font-semibold">{thai ? 'คิวเพลงใน Discord' : 'Live queue'}</h3>
        <button type="button" className="button min-h-11" disabled={off || !!busy} onClick={() => void run('queue', { action: 'queue' })}>
          {busy === 'queue' ? '…' : thai ? 'โหลดคิวล่าสุด' : 'Refresh queue'}</button>
      </div>
      <p className="muted text-sm">{thai ? 'เข้าห้องเสียงใน Discord แล้วเพิ่มเพลง หรือโหลดคิวล่าสุดเพื่อปรับความดัง ต้องมีสิทธิ์จัดการเซิร์ฟเวอร์' : 'Join voice to add a song. Refresh the queue to see volume controls. Requires Manage Server.'}</p>
      {snapshot ? <div className="grid gap-2 rounded-lg border border-white/10 p-3 text-sm" role="status">
        <p><span className="muted">Now playing:</span> {snapshot.current ? <strong className="break-words">{snapshot.current.title}</strong> : 'Nothing'}
          {snapshot.paused && <span className="muted"> (paused)</span>}{snapshot.volume !== null && <span className="muted"> · volume {snapshot.volume}%</span>}</p>
        {snapshot.waiting.length > 0 ? <ol className="grid gap-1">{snapshot.waiting.map((title, index) => <li key={index} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <span className="break-words">{index + 1}. {title}</span>
          <button type="button" className="button min-h-11" disabled={off || !!busy} onClick={() => void run('remove', { action: 'remove', position: index + 1 })}>Remove</button>
        </li>)}</ol> : <p className="muted">No songs waiting.</p>}
        {snapshot.waitingCount > snapshot.waiting.length && <p className="muted text-xs">And {snapshot.waitingCount - snapshot.waiting.length} more.</p>}
      </div> : <EmptyState title={thai ? 'ยังไม่ได้โหลดคิว' : 'Queue not loaded'} reason={thai ? 'กดโหลดคิวล่าสุดเพื่อดูเพลงที่กำลังเล่น' : 'Refresh the queue to see what’s playing in Discord.'} />}
      <div className="flex flex-wrap gap-2">
        {controls.map(([action, label]) => <button key={action} type="button" className="button min-h-11" disabled={off || !!busy}
          onClick={() => void run(action, { action })}>{busy === action ? '…' : thai ? ({ pause: 'พัก', resume: 'เล่นต่อ', skip: 'ข้าม', shuffle: 'สุ่มคิว', clear: 'ล้างคิว', stop: 'หยุด', queue: 'คิว' })[action] : label}</button>)}
      </div>
      {snapshot?.volume != null && <form key={snapshot.volume} className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault()
        void run('volume', { action: 'volume', position: Number(new FormData(event.currentTarget).get('volume')) })
      }}>
        <label className="grid gap-1 text-sm">{thai ? 'ความดัง (0–100%)' : 'Volume (0–100%)'}
          <input name="volume" type="number" className="field min-h-11" min={0} max={100} required defaultValue={snapshot.volume} disabled={off || !!busy} />
        </label>
        <button className="button min-h-11" disabled={off || !!busy}>{thai ? 'ปรับความดัง' : 'Set volume'}</button>
      </form>}
      <form className="grid gap-2" onSubmit={event => { event.preventDefault(); if (query.trim()) void run('play', { action: 'play', query }) }}>
        <TextField label={thai ? 'เพิ่มเพลง' : 'Add a song'} example="lofi beats or a catalog ID" value={query} max={playlistLimits.track} onChange={setQuery} />
        <button type="submit" className="button button-primary min-h-11 w-fit" disabled={off || !!busy || !query.trim()}>{busy === 'play' ? '…' : thai ? 'เพิ่มเข้าคิว' : 'Add to queue'}</button>
      </form>
    </section>

    <section className="grid min-w-0 max-w-3xl gap-3" aria-labelledby="music-playlists">
      <h3 id="music-playlists" className="text-base font-semibold">Saved playlists <span className="muted text-sm font-normal">({data.playlists.length}/{playlistLimits.playlists})</span></h3>
      {data.playlists.length === 0 && !draft && <EmptyState title="No playlists yet" reason="Save up to 25 songs and queue them together."
        action="Create a playlist, then press Play while you are in a voice channel." />}
      {data.playlists.map(playlist => <div key={playlist.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 p-3">
        <div className="min-w-0"><p className="break-words font-medium">{playlist.name}</p><p className="muted text-xs">{playlist.tracks.length} songs</p></div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="button min-h-11" disabled={off || !!busy} onClick={() => void run('playlist', { action: 'playlist', playlistId: playlist.id })}>
            {busy === 'playlist' ? 'Queuing…' : 'Play'}</button>
          <button type="button" className="button min-h-11" disabled={!!busy} onClick={() => setDraft({ id: playlist.id, name: playlist.name, tracks: playlist.tracks.join('\n') })}>Edit</button>
          <button type="button" className="button min-h-11" disabled={!!busy} onClick={() => void savePlaylists({ kind: 'delete', id: playlist.id }, 'Playlist deleted.')}>Delete</button>
        </div>
      </div>)}
      {draft ? <form className="grid gap-3 rounded-lg border border-white/10 p-3" onSubmit={event => {
        event.preventDefault(); void savePlaylists({ kind: 'save', id: draft.id, name: draft.name, tracks }, 'Playlist saved.')
      }}>
        <TextField label="Playlist name" example="Friday night" value={draft.name} max={playlistLimits.name} onChange={name => setDraft({ ...draft, name })} />
        <TextField label="Songs, one per line" example="lofi beats" value={draft.tracks} max={playlistLimits.tracks * (playlistLimits.track + 1)} multiline rows={6}
          hint={`Song titles or catalog IDs, up to ${playlistLimits.tracks}. ${tracks.length} entered.`} onChange={value => setDraft({ ...draft, tracks: value })} />
        {tracks.length > playlistLimits.tracks && <Notice tone="warn">Keep the playlist to {playlistLimits.tracks} songs.</Notice>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="button button-primary min-h-11" disabled={!!busy || !tracks.length || tracks.length > playlistLimits.tracks}>Save playlist</button>
          <button type="button" className="button min-h-11" onClick={() => setDraft(null)}>Cancel</button>
        </div>
      </form> : data.playlists.length < playlistLimits.playlists && <button type="button" className="button min-h-11 w-fit" disabled={!data.databaseAvailable}
        onClick={() => setDraft({ id: null, name: '', tracks: '' })}>New playlist</button>}
    </section>
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
  </div>
}
