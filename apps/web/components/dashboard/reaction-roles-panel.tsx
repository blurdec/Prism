'use client'

import { useState, type FormEvent } from 'react'
import type { ReactionRole } from '@/lib/community/reaction-roles'
import { errorText, LoadState, Notice, SelectField, send, TextField, useDashboardData, type Result } from './form-kit'

const endpoint = '/api/dashboard/reaction-roles'
type Loaded = {
  channels: { id: string; name: string }[]
  roles: { id: string; name: string }[]
  rules: ReactionRole[]
  relayConfigured: boolean
}

function displayReaction(key: string) {
  const custom = key.startsWith('custom:')
  const reference = key.slice(key.indexOf(':') + 1)
  return custom ? 'Custom reaction ' + reference : reference.split('-').map(part => 'U+' + part.toUpperCase()).join(' ')
}

export function ReactionRolesPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const [result, setResult] = useState<Result>(null)
  const [busy, setBusy] = useState(false)
  const [channelId, setChannelId] = useState<string | null>(null)
  const [roleId, setRoleId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [reaction, setReaction] = useState('')

  async function save(changes: unknown, success: string) {
    if (busy) return
    setBusy(true)
    setResult(null)
    try {
      await send(endpoint, 'POST', guildId, changes)
      setResult({ tone: 'ok', text: success })
      setReload(value => value + 1)
    } catch (cause) {
      setResult({ tone: 'error', text: errorText(cause, 'Could not confirm the change.') })
      setReload(value => value + 1)
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!channelId || !roleId || !message.trim() || !reaction.trim()) return
    void save({ action: 'add', channelId, roleId, message: message.trim(), reaction: reaction.trim() }, 'Reaction role enabled.')
  }

  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />

  const occupied = new Set(data.rules.map(rule => rule.roleId))
  const roles = data.roles.map(role => ({ id: role.id, label: role.name, disabled: occupied.has(role.id) }))
  return <div className="grid min-w-0 gap-5">
    {!data.relayConfigured && <Notice tone="warn">Connect the Member Worker to grant roles after members react. Rules can be configured first.</Notice>}
    {result && <Notice tone={result.tone}>{result.text}</Notice>}
    <p className="muted text-sm">Prism places one reaction on an existing Discord message. A member who adds that reaction gets the assigned role. Removing their reaction removes the role Prism granted.</p>
    {!roles.length && <Notice>No eligible roles. Give Prism Manage Roles and move its role above a role that does not grant moderation permissions.</Notice>}
    {!data.channels.length && <Notice>No shared text channels are visible to you and Prism.</Notice>}
    <form onSubmit={submit} className="max-w-2xl">
      <fieldset disabled={busy} className="grid min-w-0 gap-3">
        <div className="grid min-w-0 gap-3 sm:grid-cols-2">
          <SelectField label="Channel" value={channelId} onChange={setChannelId} options={data.channels.map(item => ({ id: item.id, label: '#' + item.name }))} empty="Choose a channel" />
          <SelectField label="Role" value={roleId} onChange={setRoleId} options={roles} empty="Choose a role" />
        </div>
        <TextField label="Message link or ID" value={message} onChange={setMessage} max={170} />
        <TextField label="Reaction" value={reaction} onChange={setReaction} max={160}
          hint="Enter one Unicode reaction, a code point such as U+2705, or a custom reaction as name:ID." />
        <button type="submit" className="button hotspot-button min-h-11 w-fit"
          disabled={busy || !channelId || !roleId || occupied.has(roleId) || !message.trim() || !reaction.trim()}>
          {busy ? 'Saving…' : 'Add reaction role'}
        </button>
      </fieldset>
    </form>
    <section className="grid gap-2">
      <h3 className="text-base font-semibold">Configured rules</h3>
      {data.rules.length === 0 ? <p className="muted text-sm">No reaction roles configured.</p> : <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
        {data.rules.map(rule => <li key={rule.messageId + ':' + rule.key} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0 text-sm">
            <p className="break-words">{displayReaction(rule.key)} · {data.roles.find(role => role.id === rule.roleId)?.name ?? 'Role ' + rule.roleId}</p>
            <a className="text-cyan-200 underline" href={`https://discord.com/channels/${guildId}/${rule.channelId}/${rule.messageId}`} target="_blank" rel="noopener noreferrer">Open message</a>
            {!rule.enabled && <span className="muted ml-2">Setup incomplete</span>}
          </div>
          <button className="button min-h-11" type="button" disabled={busy} onClick={() => void save({
            action: 'remove', channelId: rule.channelId, messageId: rule.messageId, key: rule.key,
          }, 'Rule removed. Existing roles and the Discord reaction remain in place.')}>Remove rule</button>
        </li>)}
      </ul>}
    </section>
  </div>
}
