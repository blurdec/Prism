'use client'

import { useState } from 'react'
import { toolLimits, type StaffModule, type StaffSettings } from '@/lib/community/settings'
import { Checklist, LoadState, Notice, SaveButton, SelectField, useDashboardData, useModuleSave } from './form-kit'

type Loaded = { settings: StaffSettings; databaseAvailable: boolean; roles: { id: string; name: string }[]; modules: { id: StaffModule; label: string }[]; canEdit: boolean }
const endpoint = '/api/dashboard/staff'

export function StaffPanel({ guildId }: { guildId: string }) {
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<StaffSettings | null>(null)
  const saver = useModuleSave<StaffSettings>(endpoint, guildId, 'staff', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const managers = (draft ?? data.settings).managers
  const set = (next: StaffSettings['managers']) => { saver.setResult(null); setDraft({ managers: next }) }
  const empty = managers.some(manager => manager.modules.length === 0)
  return <form onSubmit={event => { event.preventDefault(); void saver.save({ managers }) }} className="grid max-w-2xl gap-4">
    {!data.canEdit && <Notice tone="warn">You need Manage Server to change Manager roles.</Notice>}
    <p className="muted text-sm">Members with a Manager role can open only the modules you choose here, from the same dashboard. Every action still checks their own
      Discord permissions (for example, giving roles still needs Manage Roles). Staff & managers, Anti-nuke and server settings stay limited to Manage Server.</p>
    {managers.map((manager, index) => <fieldset key={manager.roleId + index} className="grid gap-3 rounded-lg border border-white/10 p-3">
      <SelectField label="Role" value={manager.roleId} empty="Choose a role" onChange={roleId => roleId && set(managers.map((item, position) => position === index ? { ...item, roleId } : item))}
        options={data.roles.map(role => ({ id: role.id, label: role.name, disabled: managers.some((item, position) => position !== index && item.roleId === role.id) }))} />
      <Checklist legend="Modules" items={data.modules} selected={manager.modules} limit={data.modules.length}
        onChange={modules => set(managers.map((item, position) => position === index ? { ...item, modules: modules as StaffModule[] } : item))} />
      <button type="button" className="button min-h-11 w-fit" onClick={() => set(managers.filter((_, position) => position !== index))}>Remove</button>
    </fieldset>)}
    {managers.length < toolLimits.managers && <button type="button" className="button min-h-11 w-fit" onClick={() => {
      const role = data.roles.find(item => !managers.some(manager => manager.roleId === item.id))
      if (role) set([...managers, { roleId: role.id, modules: ['tickets'] }])
    }}>Add Manager role</button>}
    {empty && <Notice tone="warn">Choose at least one module for each Manager role.</Notice>}
    {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
    <SaveButton busy={saver.busy} disabled={!data.canEdit || !data.databaseAvailable || empty} />
  </form>
}
