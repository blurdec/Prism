'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { MemberPicker } from './member-picker'
import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import { rolePermissionOptions, parseResourceChange } from '@/lib/dashboard/resource-changes'

type RoleOption = { id: string; name: string; color: number; permissions: string }
type ChannelOption = { overrides?: { id: string; allow: string; deny: string }[]; id: string; name: string; type: number; parentId: string | null }
type Props = { guildId: string } & (
  | { view: 'roles'; rows: RoleOption[] }
  | { view: 'channels'; rows: ChannelOption[]; roles: RoleOption[] }
)

const roleActions = [
  ['role-create', 'Create role'], ['role-edit', 'Edit role'], ['role-position', 'Reorder role'],
  ['role-member', 'Assign or remove a role'], ['role-delete', 'Delete role'],
] as const
const channelActions = [
  ['channel-create', 'Create channel or category'], ['channel-override', 'Edit role permissions in a channel'], ['channel-edit', 'Move channel to a category'],
  ['channel-rename', 'Rename channel or category'], ['channel-position', 'Reorder channel'], ['channel-lock', 'Lock or unlock text channel'], ['channel-delete', 'Delete channel'],
] as const

export function ResourceEditor(props: Props) {
  const thai = useLocale() === 'th'
  const [roleId, setRoleId] = useState('')
  const [bit, setBit] = useState('11')
  const router = useRouter()
  const actions = props.view === 'roles' ? roleActions : channelActions
  const [kind, setKind] = useState<string>(actions[0][0])
  const [target, setTarget] = useState('')
  const [channelType, setChannelType] = useState(0)
  const [editPermissions, setEditPermissions] = useState(false)
  const [pending, setPending] = useState(false)
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null)
  const options = props.rows.filter(row => kind === 'channel-override' ? 'type' in row && [0, 2, 5].includes(row.type) : kind !== 'channel-lock' || ('type' in row && [0, 5].includes(row.type)))
  const selected = options.find(row => row.id === target)
  const override = selected && 'overrides' in selected ? selected.overrides?.find(item => item.id === roleId) : null
  const mask = 1n << BigInt(bit)
  const previous = BigInt(override?.allow ?? 0) & mask ? 'allow' : BigInt(override?.deny ?? 0) & mask ? 'deny' : 'inherit'
  const create = kind.endsWith('-create')
  const remove = kind.endsWith('-delete')
  const roleDetails = kind === 'role-create' || kind === 'role-edit'
  const categoryOptions = props.view === 'channels' ? props.rows.filter(row => row.type === 4) : []

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const input = new FormData(event.currentTarget)
    const selection = {
      kind, id: target, roleId, bit, previous, mode: input.get('mode'), name: input.get('name'), color: input.get('color'),
      permissions: kind === 'role-create' || editPermissions ? input.getAll('permission') : null,
      confirm: input.get('confirm'), position: Number(input.get('position')),
      userId: input.get('userId'), grant: input.get('grant') === 'grant',
      type: channelType, parentId: input.get('category') || null,
      slowmode: null,
      locked: input.get('lock') === 'lock',
    }
    const change = parseResourceChange(selection)
    if (!change) {
      setResult({ ok: false, message: 'Check the selected action and required fields.' })
      return
    }
    if (change.kind === 'channel-override' && props.view === 'channels') {
      const role = props.roles.find(item => item.id === roleId)
      const permission = rolePermissionOptions.find(item => item[0] === bit)?.[1]
      if (change.mode === previous) {
        setResult({ ok: false, message: thai ? 'เลือกค่าใหม่ก่อนบันทึก' : 'Choose a different permission setting first.' })
        return
      }
      if (!role || !window.confirm((thai ? 'ยืนยันการเปลี่ยนสิทธิ์เฉพาะห้อง' : 'Confirm channel permission change') +
        '\n#' + selected?.name + ' · ' + role.name + '\n' + permission + ' · ' + previous + ' → ' + change.mode)) return
    }
    setResult(null)
    setPending(true)
    try {
      const response = await fetch('/api/dashboard/resources', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ guildId: props.guildId, changes: change }), signal: AbortSignal.timeout(20_000),
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: string } | null
        setResult({ ok: false, message: data?.error ?? 'Unable to change this Discord resource.' })
        return
      }
      // Discord may store a different name (text channels are lowercased and spaces become dashes).
      const saved = response.status === 200 ? await response.json().catch(() => null) as { name?: unknown } | null : null
      const requested = 'name' in change ? change.name : null
      setResult({ ok: true, message: typeof saved?.name === 'string' && requested !== null && saved.name !== requested
        ? `Discord confirmed the change and saved the name as “${saved.name}”.` : 'Discord confirmed the change.' })
      if (remove) setTarget('')
      router.refresh()
    } catch {
      setResult({ ok: false, message: 'The request could not be confirmed. Refresh the directory before retrying.' })
    } finally {
      setPending(false)
    }
  }

  return (
    <details className="rounded-xl border border-indigo-300/25 bg-indigo-300/5 p-3 sm:p-4">
      <summary className="min-h-9 cursor-pointer font-semibold">{thai ? props.view === 'roles' ? 'จัดการบทบาท' : 'จัดการห้อง' : 'Manage ' + props.view}</summary>
      <form className="mt-2" onSubmit={save}>
        <fieldset className="grid min-w-0 gap-3" disabled={pending}>
          <label className="grid gap-1 text-sm font-medium">{thai ? 'การจัดการ' : 'Action'}
            <select className="field min-h-11 w-full" value={kind} onChange={event => {
              setKind(event.target.value)
              setTarget('')
              setEditPermissions(false)
              setResult(null)
            }}>
              {actions.map(([value, label]) => <option key={value} value={value}>{thai && value === 'channel-override' ? 'แก้สิทธิ์บทบาทเฉพาะห้อง' : label}</option>)}
            </select>
          </label>
          {!create && <label className="grid gap-1 text-sm font-medium">{props.view === 'roles' ? 'Role' : 'Channel'}
            <select required className="field min-h-11 w-full" value={target} onChange={event => { setTarget(event.target.value); setEditPermissions(false); setResult(null) }}>
              <option value="">Choose from this server</option>
              {options.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}
            </select>
          </label>}
          {(create || selected) && <div key={kind + ':' + target} className="grid min-w-0 gap-3">
            {(roleDetails || kind === 'channel-create' || kind === 'channel-rename') && <label className="grid gap-1 text-sm font-medium">Name
              <input className="field min-h-11 w-full" name="name" required maxLength={100} defaultValue={selected?.name ?? ''}
                placeholder={kind.startsWith('role') ? 'e.g. Event team' : 'e.g. announcements'} />
              <span className="muted text-xs font-normal leading-relaxed">{kind.startsWith('role') ? 'Up to 100 characters.' : 'Text channels: lowercase letters, numbers and hyphens; Discord converts spaces to hyphens.'}</span>
            </label>}
            {roleDetails && <>
              <label className="flex min-h-11 items-center gap-2 text-sm font-medium">Color
                <input type="color" className="h-10 w-14" name="color"
                  defaultValue={selected && 'color' in selected ? '#' + selected.color.toString(16).padStart(6, '0') : '#818cf8'} />
              </label>
              {kind === 'role-edit' && <label className="flex min-h-11 items-center gap-2 text-sm">
                <input type="checkbox" checked={editPermissions} onChange={event => setEditPermissions(event.target.checked)} />
                Replace the listed role permissions
              </label>}
              {(kind === 'role-create' || editPermissions) && <div className="grid gap-1 rounded-lg border border-white/10 p-2 sm:grid-cols-2">
                {rolePermissionOptions.map(([bit, label]) => <label key={bit} className="flex min-h-9 items-center gap-2 text-sm">
                  <input type="checkbox" name="permission" value={bit}
                    defaultChecked={!!(selected && 'permissions' in selected && ((BigInt(selected.permissions) & (1n << BigInt(bit))) !== 0n))} /> {label}
                </label>)}
              </div>}
            </>}
            {kind === 'channel-rename' && <p className="muted text-xs">Prism allows one rename request per channel every 10 minutes.</p>}
            {kind === 'channel-create' && <label className="grid gap-1 text-sm font-medium">Channel type
              <select className="field min-h-11 w-full" value={channelType} onChange={event => setChannelType(Number(event.target.value))}>
                <option value={0}>Text</option><option value={2}>Voice</option><option value={4}>Category</option>
              </select>
            </label>}
            {((kind === 'channel-create' && channelType !== 4) || (kind === 'channel-edit' && selected && 'type' in selected && selected.type !== 4)) && (
              <label className="grid gap-1 text-sm font-medium">Category
                <select className="field min-h-11 w-full" name="category" defaultValue={selected && 'parentId' in selected ? selected.parentId ?? '' : ''}>
                  {selected && 'parentId' in selected && selected.parentId && !categoryOptions.some(category => category.id === selected.parentId)
                    && <option value={selected.parentId}>Current category</option>}
                  <option value="">No category</option>
                  {categoryOptions.map(category => <option key={category.id} value={category.id}>{category.name}</option>)}
                </select>
              </label>
            )}
            {props.view === 'channels' && <Link className="text-sm text-cyan-100 underline"
              href={'/dashboard/' + props.guildId + '?view=auto-delete#slowmode'}>Manage slowmode</Link>}
            {kind.endsWith('-position') && <label className="grid gap-1 text-sm font-medium">New position
              <input className="field min-h-11 w-full" type="number" name="position" min={kind === 'role-position' ? 1 : 0} max={500} required placeholder="e.g. 3" />
              <span className="muted text-xs font-normal leading-relaxed">{kind === 'role-position' ? '1 is just above @everyone. Higher numbers sit higher in the list, but never above Prism’s own top role.' : '0 is the top of its category.'}</span>
            </label>}
            {kind === 'role-member' && <>
              <MemberPicker guildId={props.guildId} label="Member" name="userId" required />
              <label className="grid gap-1 text-sm font-medium">Membership
                <select name="grant" className="field min-h-11 w-full"><option value="grant">Assign role</option><option value="remove">Remove role</option></select>
              </label>
            </>}
            {kind === 'channel-override' && props.view === 'channels' && <>
              <p className="muted text-sm">{thai ? 'ต้องมีสิทธิ์จัดการห้องและบทบาท เลือกบทบาทที่ต่ำกว่าคุณและ Prism การแก้ไขอาจยกเลิกการซิงก์กับหมวดหมู่' : 'Requires Manage Channels and Manage Roles. Choose a role below yours and Prism. Editing may desync this channel from its category.'}</p>
              <label className="grid gap-1 text-sm">{thai ? 'บทบาท' : 'Role'}
                <select className="field min-h-11" required value={roleId} onChange={e => setRoleId(e.target.value)}>
                  <option value="">{thai ? 'เลือกบทบาท' : 'Choose role'}</option>
                  {props.roles.map(role => <option key={role.id} value={role.id}>{role.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">{thai ? 'สิทธิ์' : 'Permission'}
                <select className="field min-h-11" value={bit} onChange={e => setBit(e.target.value)}>
                  {rolePermissionOptions.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                </select>
              </label>
              <label className="grid gap-1 text-sm">{thai ? 'ค่าสิทธิ์ในห้องนี้' : 'Channel override'}
                <select key={roleId + bit + previous} className="field min-h-11" name="mode" defaultValue={previous} required>
                  <option value="inherit">{thai ? 'ใช้สิทธิ์เดิมของเซิร์ฟเวอร์' : 'Inherit'}</option>
                  <option value="allow">{thai ? 'อนุญาต' : 'Allow'}</option>
                  <option value="deny">{thai ? 'ไม่อนุญาต' : 'Deny'}</option>
                </select>
              </label>
            </>}
            {kind === 'channel-lock' && <label className="grid gap-1 text-sm font-medium">@everyone Send Messages override
              <select name="lock" className="field min-h-11 w-full"><option value="lock">Deny sending messages</option><option value="unlock">Remove the deny override</option></select>
              <span className="muted text-xs">Other role and member overrides still apply.</span>
            </label>}
            {remove && <label className="grid gap-1 text-sm font-medium text-rose-100">
              Enter the current name to confirm deletion
              <input className="field min-h-11 w-full" name="confirm" required maxLength={100} placeholder={selected?.name} autoComplete="off" />
            </label>}
            <button className={`button min-h-11 w-fit ${remove ? 'text-rose-100' : 'button-primary'}`} type="submit">
              {pending ? 'Saving…' : remove ? 'Permanently delete' : thai ? 'บันทึกใน Discord' : 'Apply in Discord'}
            </button>
          </div>}
        </fieldset>
        {result && <p role={result.ok ? 'status' : 'alert'} className={`mt-3 text-sm ${result.ok ? 'text-emerald-200' : 'text-rose-200'}`}>{result.message}</p>}
      </form>
    </details>
  )
}
