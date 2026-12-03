'use client'

import { useEffect, useState, type FormEvent } from 'react'
import type { BotProfileChange } from '@/lib/dashboard/bot-profile'

type Profile = { nick: string; bio: string | null; hasAvatar: boolean; hasBanner: boolean; canChangeNickname: boolean }
const endpoint = '/api/dashboard/bot-profile'

function dataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read the image.'))
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the image.'))
    reader.readAsDataURL(file)
  })
}

export function BotProfileEditor({ guildId }: { guildId: string }) {
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    fetch(endpoint + '?' + new URLSearchParams({ guildId }), { signal: controller.signal })
      .then(async response => {
        const body = await response.json()
        if (!response.ok) throw new Error(body.error || 'Could not load the server profile.')
        if (!controller.signal.aborted) setProfile(body)
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'Could not load the server profile.')
      })
    return () => controller.abort()
  }, [guildId, retry])

  async function save(getChanges: () => BotProfileChange | Promise<BotProfileChange>) {
    if (busy) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      const changes = await getChanges()
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId, changes }),
      })
      const body = await response.json()
      if (!response.ok) throw new Error(body.error || 'Discord did not update the profile.')
      setProfile(body)
      setStatus('Server profile updated in Discord.')
    } catch (error) {
      setError(error instanceof Error ? error.message : 'Could not update the server profile.')
    } finally {
      setBusy(false)
    }
  }

  function saveText(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!profile) return
    const fields = new FormData(event.currentTarget)
    const nick = String(fields.get('nick') ?? '').trim()
    const bio = String(fields.get('bio') ?? '').trim()
    const changes: BotProfileChange = {}
    if (profile.canChangeNickname && nick !== profile.nick) changes.nick = nick || null
    if (bio !== (profile.bio ?? '')) changes.bio = bio || null
    if (!Object.keys(changes).length) { setError(''); setStatus('There are no changes to save.'); return }
    void save(() => changes)
  }

  function saveImage(event: FormEvent<HTMLFormElement>, field: 'avatar' | 'banner') {
    event.preventDefault()
    const file = new FormData(event.currentTarget).get(field)
    void save(async () => {
      if (!(file instanceof File) || !file.size || file.size > 1024 * 1024 || !['image/png', 'image/jpeg'].includes(file.type)) {
        throw new Error('Choose a PNG or JPEG image up to 1 MB.')
      }
      return { [field]: await dataUrl(file) }
    })
  }

  if (!profile && !error) return <p className="muted text-sm" role="status">Loading Prism’s profile from Discord…</p>
  return <div className="grid gap-4">
    {error && <div className="grid gap-2">
      <p role="alert" className="text-sm text-red-300">{error}</p>
      <button type="button" className="button min-h-11 w-fit" onClick={() => { setError(''); setRetry(value => value + 1) }}>Reload profile</button>
    </div>}
    {status && <p className="text-sm text-emerald-300" role="status">{status}</p>}
    {profile && <>
      <form key={profile.nick + ':' + profile.bio} onSubmit={saveText}>
        <fieldset disabled={busy} className="grid min-w-0 gap-3">
          <label className="grid gap-1 text-sm">Server nickname
            <input className="field min-h-11 w-full" name="nick" defaultValue={profile.nick} disabled={!profile.canChangeNickname} maxLength={32} />
          </label>
          {!profile.canChangeNickname && <p className="muted text-sm">Give Prism the Change Nickname permission in Discord to edit this field.</p>}
          <label className="grid gap-1 text-sm">Server bio
            <textarea className="field w-full resize-y" name="bio" rows={3} defaultValue={profile.bio ?? ''} maxLength={190} />
          </label>
          <p className="muted text-xs">{profile.bio === null ? 'Discord did not return the current bio. Enter a new one or reset it.' : 'Clear a field to restore its default.'}</p>
          <div className="flex flex-wrap gap-2">
            <button type="submit" className="button hotspot-button min-h-11 w-fit">{busy ? 'Saving…' : 'Save profile'}</button>
            {profile.bio !== '' && <button type="button" className="button min-h-11" onClick={() => void save(() => ({ bio: null }))}>Reset bio</button>}
          </div>
        </fieldset>
      </form>
      <div className="grid gap-4 sm:grid-cols-2">
        {(['avatar', 'banner'] as const).map(field => {
          const custom = field === 'avatar' ? profile.hasAvatar : profile.hasBanner
          return <form key={field} onSubmit={event => saveImage(event, field)} className="min-w-0 rounded-xl border border-white/10 p-3">
            <fieldset disabled={busy} className="grid min-w-0 gap-2">
              <label className="grid min-w-0 gap-1 text-sm">
                {field === 'avatar' ? 'Server avatar' : 'Server banner'}
                <input name={field} className="field min-h-11 w-full min-w-0 text-xs" type="file" accept="image/png,image/jpeg" required />
              </label>
              <p className="muted text-xs">{custom ? 'Custom image set.' : 'Using the default image.'} PNG or JPEG, up to 1 MB.</p>
              <div className="flex flex-wrap gap-2">
                <button type="submit" className="button min-h-11">Upload</button>
                {custom && <button type="button" className="button min-h-11" onClick={() => void save(() => ({ [field]: null }))}>Reset</button>}
              </div>
            </fieldset>
          </form>
        })}
      </div>
    </>}
  </div>
}
