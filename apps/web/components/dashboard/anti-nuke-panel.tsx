'use client'

import { useState } from 'react'
import { antiNukeActions, toolLimits, type AntiNukeAction, type AntiNukeSettings } from '@/lib/community/settings'
import { Checklist, LoadState, Notice, NumberField, SaveButton, SelectField, Toggle, channelLabel, dateFormat, useDashboardData, useModuleSave, type PickerChannel, EmptyState } from './form-kit'
import { MemberPicker } from './member-picker'

type Loaded = {
  settings: AntiNukeSettings; databaseAvailable: boolean; channels: PickerChannel[]; relayConfigured: boolean; canEdit: boolean
  roles: { id: string; name: string }[]; labels: Record<AntiNukeAction, string>
  triggers: { createdAt: string; actorId: string; action: AntiNukeAction; count: number; mode: string }[]
  permissions: { viewAuditLog: boolean; manageRoles: boolean }
}
const endpoint = '/api/dashboard/anti-nuke'

export function AntiNukePanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<AntiNukeSettings | null>(null)
  const [trusted, setTrusted] = useState('')
  const saver = useModuleSave<AntiNukeSettings>(endpoint, guildId, 'antiNuke', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<AntiNukeSettings>) => { saver.setResult(null); setDraft({ ...settings, ...value }) }
  const notes = [
    !data.canEdit && 'Only the server owner or an Administrator can change Anti-nuke.',
    !data.relayConfigured && 'Prism isn’t receiving changes to the Discord audit log. Ask Prism support to check the connection before relying on Anti-nuke.',
    !data.permissions.viewAuditLog && 'Prism needs View Audit Log.',
    settings.mode === 'strip' && !data.permissions.manageRoles && 'Prism needs Manage Roles to remove roles.',
  ].filter(Boolean) as string[]
  return <div className="min-w-0 space-y-6">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-4">
      <Toggle label="Turn on Anti-nuke" checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint="Counts destructive changes per account from the Discord audit log. Prism itself, the trusted list and the server owner are never restricted." />
      <SelectField label="Alert channel" value={settings.logChannelId} empty="Choose a channel" onChange={logChannelId => update({ logChannelId })}
        options={data.channels.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} />
      <div className="grid gap-4 sm:grid-cols-2">
        <NumberField label="Changes" value={settings.threshold} range={toolLimits.antiNukeThreshold} onChange={threshold => update({ threshold })} />
        <NumberField label="Within" value={settings.windowSeconds} range={toolLimits.antiNukeWindow} suffix="seconds" onChange={windowSeconds => update({ windowSeconds })} />
      </div>
      <Checklist legend="Count these changes" items={antiNukeActions.map(id => ({ id, label: data.labels[id] }))} selected={settings.actions} limit={antiNukeActions.length}
        onChange={actions => update({ actions: antiNukeActions.filter(id => actions.includes(id)) })} />
      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Response</legend>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="radio" className="mt-1" name="mode" checked={settings.mode === 'alert'} onChange={() => update({ mode: 'alert' })} />
          <span>Alert only<span className="muted block text-xs">Post an alert for your team. Recommended while you test.</span></span></label>
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="radio" className="mt-1" name="mode" checked={settings.mode === 'strip'} onChange={() => update({ mode: 'strip' })} />
          <span>Alert and remove dangerous roles<span className="muted block text-xs">Removes roles with Administrator, Manage Server, Roles, Channels, Webhooks, Ban or Kick that sit below Prism. Prism never bans.</span></span></label>
      </fieldset>
      <Checklist legend="Trusted roles" items={data.roles.map(role => ({ id: role.id, label: role.name }))} selected={settings.trustedRoleIds} limit={toolLimits.trusted} onChange={trustedRoleIds => update({ trustedRoleIds })} />
      <fieldset className="grid gap-2"><legend className="text-sm font-medium">Trusted accounts <span className="muted font-normal">({settings.trustedUserIds.length}/{toolLimits.trusted})</span></legend>
        {settings.trustedUserIds.map(id => <div key={id} className="flex items-center justify-between gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm">
          <span className="font-mono text-xs">{id}</span>
          <button type="button" className="button min-h-11" onClick={() => update({ trustedUserIds: settings.trustedUserIds.filter(item => item !== id) })}>Remove</button>
        </div>)}
        <div className="flex flex-wrap items-end gap-2">
          <MemberPicker guildId={guildId} label="Add a trusted account" className="w-full sm:w-80" value={trusted} onChange={setTrusted} />
          <button type="button" className="button min-h-11" disabled={!/^\d{17,20}$/.test(trusted) || settings.trustedUserIds.includes(trusted) || settings.trustedUserIds.length >= toolLimits.trusted}
            onClick={() => { update({ trustedUserIds: [...settings.trustedUserIds, trusted] }); setTrusted('') }}>Add</button>
        </div>
      </fieldset>
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.canEdit || !data.databaseAvailable || (settings.enabled && (!settings.logChannelId || !settings.actions.length))} />
    </form>
    <section className="grid gap-2" aria-labelledby="antinuke-recent">
      <h3 id="antinuke-recent" className="text-base font-semibold">Recent alerts</h3>
      {data.triggers.length === 0 ? <EmptyState title="No alerts yet" reason="Prism hasn’t seen anyone make mass changes that cross your limit." action="Nothing to do. Alerts appear here and in the alert channel when the limit is reached." /> :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.triggers.map(row => <li key={row.createdAt + row.actorId} className="px-3 py-2 text-sm">
            <span className="font-mono text-xs">{row.actorId}</span> · {row.count} changes · latest {data.labels[row.action]?.toLowerCase() ?? row.action}
            <span className="muted block text-xs">{dateFormat.format(new Date(row.createdAt))} · {row.mode === 'strip' ? 'roles removed where possible' : 'alert only'}</span>
          </li>)}
        </ul>}
    </section>
  </div>
}
