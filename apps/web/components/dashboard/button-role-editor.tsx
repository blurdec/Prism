'use client'

import { SampleBadge } from './form-kit'
import { useEffect, useRef, useState, type FormEvent } from 'react'

type Option = { id: string; name: string }
type Choices = { roles: Option[]; channels: Option[] }
import type { RolePanelKind } from '@/lib/discord/button-roles'
import { retryGet } from '@/lib/dashboard/retry-get'

const endpoint = '/api/dashboard/button-roles'

export function ButtonRoleEditor({ guildId, kind = 'roles' }: { guildId: string; kind?: RolePanelKind }) {
  const verification = kind === 'verification'
  const [message, setMessage] = useState(verification ? 'อ่านกฎของเซิร์ฟเวอร์ แล้วกด ✅ ยืนยันตัวตน เพื่อรับยศสมาชิกและเห็นห้องทั้งหมด' : 'Choose whether you want this role.')
  const [options, setOptions] = useState<Choices | null>(null)
  const [error, setError] = useState('')
  const [sending, setSending] = useState(false)
  const [url, setUrl] = useState('')
  const [reload, setReload] = useState(0)
  const [style, setStyle] = useState<'buttons' | 'menu'>('buttons')
  const [why, setWhy] = useState('การยืนยันตัวตนช่วยกันบอทและแอคเคาท์สแปม ทำให้ทุกคนในเซิร์ฟเวอร์ปลอดภัย กดยืนยันแล้วจะเห็นห้องทั้งหมดทันที')
  const [success, setSuccess] = useState('✅ ยืนยันตัวตนสำเร็จ ยินดีต้อนรับเข้าสู่เซิร์ฟเวอร์นะ!')
  const menu = !verification && style === 'menu'
  const attempt = useRef<{ key: string; nonce: string } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    async function load() {
      try {
        const response = await retryGet(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, {
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(12000)]),
        })
        const data = await response.json()
        if (!response.ok) throw new Error(data.error)
        setOptions(data as Choices)
      } catch (cause) {
        if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : 'Could not load Discord settings.')
      }
    }
    void load()
    return () => controller.abort()
  }, [guildId, reload])

  async function publish(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (sending || url) return
    const form = new FormData(event.currentTarget)
    const roleIds = form.getAll('roleIds').map(String)
    if (menu && (!roleIds.length || roleIds.length > 25)) { setError('Choose between 1 and 25 roles for the menu.'); return }
    const changes = menu
      ? { kind: 'menu', roleIds, multi: form.get('multi') === 'on', channelId: form.get('channelId'), message }
      : { roleId: form.get('roleId'), channelId: form.get('channelId'), message, ...(verification ? { kind, why: why.trim(), success: success.trim() } : {}) }
    const key = JSON.stringify(changes)
    const current = attempt.current?.key === key ? attempt.current : { key, nonce: crypto.randomUUID().replaceAll('-', '').slice(0, 24) }
    attempt.current = current
    setSending(true)
    setError('')
    try {
      const response = await fetch(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15000),
        body: JSON.stringify({ guildId, changes: { ...changes, nonce: current.nonce } }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error)
      setUrl(data.url)
      attempt.current = null
    } catch (cause) {
      setError(cause instanceof Error && cause.name !== 'TimeoutError' ? cause.message : 'Could not confirm delivery. Check Discord before retrying.')
    } finally {
      setSending(false)
    }
  }

  if (!options) return error
    ? <div className="space-y-3"><p role="alert" className="text-rose-200">{error}</p><button type="button" className="button" onClick={() => { setError(''); setReload(value => value + 1) }}>Try again</button></div>
    : <p role="status" className="muted">Loading Discord roles and channels…</p>

  if (!options.roles.length || !options.channels.length) return <p className="muted">
    {!options.roles.length ? 'No eligible roles. Give Prism Manage Roles and move its role above an ordinary member role. Your account also needs permission to manage that role.'
      : 'No eligible text channels. Check that you and Prism can view the channel, send messages and embed links.'}
  </p>

  return <form className="space-y-4" onSubmit={publish}>
    <fieldset disabled={sending || Boolean(url)} className="grid gap-4 sm:grid-cols-2">
      <label className="grid gap-1 text-sm">Discord channel
        <select className="field" name="channelId" defaultValue="" required>
          <option value="" disabled>Choose channel</option>
          {options.channels.map(channel => <option key={channel.id} value={channel.id}>#{channel.name}</option>)}
        </select>
      </label>
      {!verification && <label className="grid gap-1 text-sm">Panel style
        <select className="field" value={style} onChange={event => setStyle(event.target.value as 'buttons' | 'menu')}>
          <option value="buttons">Buttons (one role)</option>
          <option value="menu">Dropdown menu (up to 25 roles)</option>
        </select>
      </label>}
      {menu ? <>
        <label className="grid gap-1 text-sm sm:col-span-2">Roles in the menu
          <select className="field min-h-32" name="roleIds" multiple required size={Math.min(8, options.roles.length)}>
            {options.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
          </select>
          <span className="muted text-xs">Hold Ctrl (Cmd on Mac) to choose several. Up to 25 roles.</span>
        </label>
        <label className="flex min-h-11 items-center gap-3 text-sm sm:col-span-2"><input type="checkbox" name="multi" className="size-4" defaultChecked /> Members can pick more than one role</label>
      </> : <label className="grid gap-1 text-sm">{verification ? 'Role granted after acceptance' : 'Role members can choose'}
        <select className="field" name="roleId" defaultValue="" required>
          <option value="" disabled>Choose role</option>
          {options.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select>
      </label>}
      <label className="grid gap-1 text-sm sm:col-span-2">Panel message
        <textarea className="field" name="message" rows={3} maxLength={500} value={message} onChange={event => setMessage(event.target.value)} required placeholder="e.g. Pick the games you play to get pinged for game nights." />
      </label>
      {verification && <>
        <label className="grid gap-1 text-sm sm:col-span-2">คำตอบของปุ่ม “ทำไมต้องยืนยัน?” (เว้นว่างเพื่อซ่อนปุ่ม)
          <textarea className="field" rows={3} maxLength={1000} value={why} onChange={event => setWhy(event.target.value)} />
        </label>
        <label className="grid gap-1 text-sm sm:col-span-2">ข้อความเมื่อยืนยันสำเร็จ (เห็นเฉพาะคนที่กด)
          <textarea className="field" rows={2} maxLength={500} value={success} onChange={event => setSuccess(event.target.value)} />
        </label>
      </>}
    </fieldset>
    {verification ? <>
      <div className="rounded-xl border border-indigo-300/20 bg-indigo-400/5 p-4">
        <p className="muted mb-2 flex items-center gap-2 text-xs font-semibold">Discord preview <SampleBadge /></p>
        <p className="whitespace-pre-wrap break-words text-sm">{message.trim() || 'Your message appears here.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className="rounded-lg bg-emerald-500/30 px-3 py-2 text-sm font-semibold text-emerald-50">✅ ยืนยันตัวตน · Verify</span>
          {why.trim() && <span className="rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold">❔ ทำไมต้องยืนยัน?</span>}
        </div>
      </div>
      <p className="muted text-sm">Link or post your server rules where new members can see them. If you want the role to unlock other channels, set those channel permissions in Discord and keep the verification channel visible to new members.</p>
    </> : <p className="muted text-sm">{menu
      ? 'Prism posts a message with one dropdown. Members pick roles and clear the ones they unselect; with one-role menus, choosing a role removes the others in the menu. To stop new sign-ups, delete that message in Discord.'
      : 'Prism posts a message with Get role and Remove role buttons. To stop new sign-ups, delete that message in Discord.'}</p>}
    {url ? <div role="status" className="flex flex-wrap items-center gap-3">
      <a href={url} className="button" target="_blank" rel="noopener noreferrer">Open published panel in Discord</a>
      <button type="button" className="button" onClick={() => setUrl('')}>Publish another panel</button>
    </div> : <button type="submit" className="button button-primary" disabled={sending}>{sending ? 'Publishing…' : 'Publish panel to Discord'}</button>}
    {error && <p role="alert" className="text-rose-200">{error}</p>}
  </form>
}
