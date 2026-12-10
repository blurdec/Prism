'use client'

import { MessageVariablePicker } from './message-variable-picker'
import { chamberName } from '@/lib/community/chamber-name'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { useState } from 'react'
import { toolLimits, type ChamberSettings } from '@/lib/community/settings'
import { LoadState, Notice, NumberField, SaveButton, SelectField, TextField, Toggle, channelLabel, dateFormat, useDashboardData, useModuleSave, type PickerChannel } from './form-kit'

type Pair = { you: boolean; prism: boolean }
type Loaded = {
  settings: ChamberSettings; databaseAvailable: boolean; channels: PickerChannel[]; relayConfigured: boolean
  chambers: { id: string; ownerId: string; channelId: string | null; locked: boolean; createdAt: string }[]
  permissions: { manageChannels: Pair; moveMembers: boolean; manageRoles: boolean }
}
const endpoint = '/api/dashboard/chambers'

export function ChambersPanel({ guildId }: { guildId: string }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const [reload, setReload] = useState(0)
  const { data, setData, error } = useDashboardData<Loaded>(`${endpoint}?guildId=${encodeURIComponent(guildId)}`, reload)
  const [draft, setDraft] = useState<ChamberSettings | null>(null)
  const saver = useModuleSave<ChamberSettings>(endpoint, guildId, 'chambers', settings => { if (data) setData({ ...data, settings }); setDraft(null) })
  if (!data) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (value: Partial<ChamberSettings>) => { saver.setResult(null); setDraft({ ...settings, ...value }) }
  const voice = data.channels.filter(channel => channel.type === 2)
  const categories = data.channels.filter(channel => channel.type === 4)
  const notes = [
    !data.relayConfigured && 'Prism can’t create a voice room when someone joins right now. Ask Prism support to check the connection.',
    !data.permissions.manageChannels.you && 'Your account needs Manage Channels to set up Chambers.',
    !(data.permissions.manageChannels.prism && data.permissions.moveMembers) && 'Prism needs Manage Channels and Move Members.',
    !data.permissions.manageRoles && t(
      'Prism ต้องมีสิทธิ์ Manage Roles เพื่อเปลี่ยนสิทธิ์ห้อง รับเป็นเจ้าของ หรือโอนห้อง',
      'Prism needs Manage Roles to change room access, claim a room, or transfer it.',
    ),
    !data.databaseAvailable && 'The Chambers database is unavailable. Changes cannot be saved right now.',
  ].filter(Boolean) as string[]
  return <div className="min-w-0 space-y-6">
    {notes.map(note => <Notice key={note} tone="warn">{note}</Notice>)}
    <form onSubmit={event => { event.preventDefault(); void saver.save(settings) }} className="grid max-w-2xl gap-4">
      <Toggle label={t('เปิดใช้ Chambers', 'Turn on Chambers')} checked={settings.enabled} onChange={enabled => update({ enabled })}
        hint={t('สมาชิกมีห้องได้คนละหนึ่งห้อง Prism ลบห้องเมื่อคนสุดท้ายออก', 'Each member can own one room. Prism removes the room when the last person leaves.')} />
      <SelectField label="Lobby voice channel" value={settings.lobbyChannelId} empty="Choose a voice channel" onChange={lobbyChannelId => update({ lobbyChannelId })}
        options={voice.map(channel => ({ id: channel.id, label: channelLabel(channel) }))} hint="Members join this channel to get their own Chamber." />
      <SelectField label="Category for Chambers" value={settings.categoryId} empty="Choose a category" onChange={categoryId => update({ categoryId })}
        options={categories.map(channel => ({ id: channel.id, label: channel.name }))} hint="New Chambers copy this category’s permissions." />
      <TextField label={t('ชื่อห้องชั่วคราว', 'Temporary room name')} example={t('เช่น ห้องพักทีม', 'e.g. Team room')} value={settings.nameTemplate} max={toolLimits.chamberName} onChange={nameTemplate => update({ nameTemplate })} />
      <MessageVariablePicker
        fields={[{ key: 'nameTemplate', label: t('ชื่อห้องชั่วคราว', 'Temporary room name'), value: settings.nameTemplate, limit: toolLimits.chamberName }]}
        variables={[{ token: 'name', label: t('ชื่อที่แสดงของสมาชิก', 'Member’s display name'), example: 'Nina' }]}
        initialField="nameTemplate"
        onInsert={(key, value) => update({ [key]: value })}
      />
      <p className="muted text-sm">{t('ตัวอย่างชื่อห้อง', 'Example room name')} · {chamberName(settings.nameTemplate, 'Nina')}</p>
      <NumberField label="Member limit" value={settings.userLimit} range={toolLimits.userLimit} suffix="members" hint="0 means no limit." onChange={userLimit => update({ userLimit })} />
      {saver.result && <Notice tone={saver.result.tone}>{saver.result.text}</Notice>}
      <SaveButton busy={saver.busy} disabled={!data.databaseAvailable || (settings.enabled && (!settings.lobbyChannelId || !settings.categoryId))} />
      {settings.enabled && <p className="muted text-sm">{t('บันทึกการตั้งค่าเพื่ออัปเดตคำสั่ง /voice ของเซิร์ฟเวอร์', 'Save settings to refresh this server’s /voice commands.')}</p>}
    </form>
    <section className="grid gap-2" aria-labelledby="chambers-controls">
      <h3 id="chambers-controls" className="text-base font-semibold">{t('การควบคุมห้องใน Discord', 'Room controls in Discord')}</h3>
      <p className="muted text-sm">{t(
        'ใช้แผงในแชทของห้องเสียงหรือคำสั่ง /voice เพื่อเปลี่ยนชื่อ จำกัดจำนวนคน ล็อก ปลดล็อก ซ่อน และแสดงห้อง',
        'Use the panel in the room’s voice chat or /voice to rename, limit, lock, unlock, hide, or show the room.',
      )}</p>
      <p className="muted text-sm">{t(
        'ใช้ /voice claim ในห้องเมื่อเจ้าของออกแล้ว หรือ /voice transfer เพื่อโอนให้สมาชิกคนอื่นที่อยู่ในห้องเดียวกัน',
        'Use /voice claim while in the room after the owner leaves, or /voice transfer to give it to another member in the same voice room.',
      )}</p>
    </section>
    <section className="grid gap-2" aria-labelledby="chambers-open">
      <h3 id="chambers-open" className="text-base font-semibold">Open Chambers</h3>
      {data.chambers.length === 0 ? <p className="muted text-sm">No Chambers are open.</p> :
        <ul className="divide-y divide-white/10 rounded-lg border border-white/10">
          {data.chambers.map(row => <li key={row.id} className="flex flex-wrap justify-between gap-2 px-3 py-2 text-sm">
            <span className="font-mono text-xs">{row.channelId ?? 'being created'}</span>
            <span className="muted text-xs">{row.locked ? 'Locked · ' : ''}since {dateFormat.format(new Date(row.createdAt))}</span>
          </li>)}
        </ul>}
    </section>
  </div>
}
