'use client'

import { MessageVariablePicker } from './message-variable-picker'

import { useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { toolLimits, type BirthdaySettings, type TimedRoleSettings } from '@/lib/community/settings'
import { birthdayMessage, thaiMonths } from '@/lib/community/birthdays'
import { ChannelPicker, ColorField, dateFormat, errorText, IdField, LoadState, Notice, NumberField, roleOptions, SaveButton, SelectField, send, TextField, Toggle,
  useDashboardData, useModuleSave, type PickerChannel, type PickerRole, type Result } from './form-kit'

const endpoint = '/api/dashboard/birthdays'
type Loaded = {
  birthdays: BirthdaySettings; timedRoles: TimedRoleSettings; databaseAvailable: boolean
  upcoming: { userId: string; month: number; day: number; inDays: number }[]; birthdayCount: number
  running: { userId: string; roleId: string; expiresAt: string; grantedBy: string | null; lastError: string | null }[]
  channels: PickerChannel[]; roles: PickerRole[]; manageRoles: { you: boolean; prism: boolean }
}

/** /birthday greetings with an optional 24-hour role, and /temprole roles that Prism removes when they expire. */
export function BirthdaysPanel({ guildId }: { guildId: string }) {
  const th = useLocale() === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const [reload, setReload] = useState(0)
  const [birthdayDraft, setBirthdayDraft] = useState<BirthdaySettings | null>(null)
  const [timedDraft, setTimedDraft] = useState<TimedRoleSettings | null>(null)
  const [grant, setGrant] = useState({ userId: '', roleId: null as string | null, days: 30, hours: 0 })
  const [actionResult, setActionResult] = useState<Result>(null)
  const [acting, setActing] = useState(false)
  const refresh = () => setReload(value => value + 1)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const birthdaySave = useModuleSave<BirthdaySettings>(endpoint, guildId, 'birthdays', saved => setBirthdayDraft(saved))
  const timedSave = useModuleSave<TimedRoleSettings>(endpoint, guildId, 'timedRoles', saved => { setTimedDraft(saved); refresh() })
  if (!data || error) return <LoadState error={error} retry={refresh} />

  const birthdays = birthdayDraft ?? data.birthdays
  const timed = timedDraft ?? data.timedRoles
  const roleName = (id: string) => data.roles.find(role => role.id === id)?.name ?? id
  const updateBirthdays = (patch: Partial<BirthdaySettings>) => { setBirthdayDraft({ ...birthdays, ...patch }); birthdaySave.setResult(null) }
  const preview = birthdayMessage(birthdays, ['0'], birthdays.roleId)
  const previewText = (preview.embeds[0]?.description ?? '').replaceAll('<@0>', t('@สมาชิก', '@Member')).replace(/<@&(\d+)>/g, (_, id: string) => '@' + roleName(id))

  async function act(changes: unknown, done: string, after?: () => void) {
    if (acting) return
    setActing(true)
    setActionResult(null)
    try {
      await send(endpoint, 'POST', guildId, changes)
      setActionResult({ tone: 'ok', text: done })
      after?.()
      refresh()
    } catch (cause) {
      setActionResult({ tone: 'error', text: errorText(cause, t('บันทึกไม่สำเร็จ ลองอีกครั้ง', 'Could not save. Try again.')) })
    } finally {
      setActing(false)
    }
  }
  const submitBirthdays = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void birthdaySave.save(birthdays) }
  const submitGrant = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!grant.roleId) return
    void act({ action: 'grant', userId: grant.userId, roleId: grant.roleId, minutes: (grant.days * 24 + grant.hours) * 60 },
      t('ให้ยศแล้ว Prism จะเอาออกเองเมื่อหมดเวลา', 'Role given. Prism removes it when the time is up.'), () => setGrant({ ...grant, userId: '' }))
  }
  const tone = (result: Result) => result?.tone === 'ok' ? 'ok' : result?.tone === 'warn' ? 'warn' : 'error'

  return <div className="grid min-w-0 gap-6">
    <section className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]" aria-labelledby="birthday-heading">
      <form onSubmit={submitBirthdays} className="panel grid min-w-0 gap-4">
        <h3 id="birthday-heading" className="text-lg font-semibold">{t('วันเกิด', 'Birthdays')}</h3>
        <Notice>{t('สมาชิกพิมพ์ /birthday set แล้วใส่วันกับเดือนเกิด (ไม่เก็บปีเกิด) Prism อวยพรตอนเที่ยงคืนเวลาไทยในห้องที่เลือก และให้ยศพิเศษ 24 ชั่วโมงถ้าตั้งไว้',
          'Members type /birthday set with their day and month (no year is stored). Prism greets them at midnight Bangkok time in the chosen channel, with an optional role for 24 hours.')}</Notice>
        <fieldset disabled={birthdaySave.busy} className="grid gap-4">
          <Toggle label={t('เปิดวันเกิด', 'Turn on birthdays')} checked={birthdays.enabled} onChange={enabled => updateBirthdays({ enabled })} />
          <ChannelPicker label={t('ห้องอวยพร', 'Greeting channel')} value={birthdays.channelId ?? ''} channels={data.channels} empty={t('เลือกห้อง', 'Choose a channel')}
            onChange={channelId => updateBirthdays({ channelId: channelId || null })} />
          <SelectField label={t('ยศวันเกิด (ไม่บังคับ)', 'Birthday role (optional)')} value={birthdays.roleId} empty={t('ไม่ให้ยศ', 'No role')}
            options={roleOptions(data.roles, true)} onChange={roleId => updateBirthdays({ roleId })}
            hint={t('ให้ตอนอวยพรและเอาออกเองหลัง 24 ชั่วโมง Prism ต้องมีสิทธิ์ Manage Roles และยศสูงกว่ายศนี้', 'Given with the greeting and removed after 24 hours. Prism needs Manage Roles and a higher role.')} />
          <TextField label={t('ข้อความอวยพร', 'Greeting')} value={birthdays.message} max={toolLimits.birthdayMessage} multiline rows={3} onChange={message => updateBirthdays({ message })} />
          <MessageVariablePicker
            fields={[{ key: 'message', label: t('ข้อความอวยพร', 'Greeting'), value: birthdays.message, limit: toolLimits.birthdayMessage }]}
            variables={[
              { token: 'members', label: t('แท็กเจ้าของวันเกิด', 'Birthday mentions'), example: t('@สมาชิก', '@Member') },
              { token: 'count', label: t('จำนวนเจ้าของวันเกิด', 'Birthday count'), example: '1' },
            ]}
            initialField="message"
            onInsert={(key, value) => updateBirthdays({ [key]: value })}
          />
          <ColorField label={t('สีแถบข้าง', 'Accent colour')} value={birthdays.color} onChange={color => updateBirthdays({ color })} />
          <SaveButton busy={birthdaySave.busy} disabled={!data.databaseAvailable} label={t('บันทึก', 'Save')} />
        </fieldset>
        {birthdaySave.result && <Notice tone={tone(birthdaySave.result)}>{birthdaySave.result.text}</Notice>}
      </form>
      <div className="grid min-w-0 gap-4">
        <section className="panel min-w-0 space-y-3">
          <h4 className="font-semibold">{t('ตัวอย่าง', 'Preview')}</h4>
          <div className="space-y-2 rounded-md border-l-4 bg-[#13131b] p-3" style={{ borderLeftColor: birthdays.color }}>
            <p className="font-semibold">{preview.embeds[0]?.title}</p>
            <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-200">{previewText}</p>
          </div>
        </section>
        <section className="panel min-w-0 space-y-3">
          <h4 className="font-semibold">{t(`วันเกิดที่กำลังจะมาถึง · บันทึกแล้ว ${data.birthdayCount} คน`, `Coming up · ${data.birthdayCount} saved`)}</h4>
          {data.upcoming.length === 0 ? <p className="muted text-sm">{t('ยังไม่มีใครบันทึกวันเกิด', 'Nobody has saved a birthday yet.')}</p>
            : <ul className="grid gap-1 text-sm">{data.upcoming.map(row => <li key={row.userId} className="flex justify-between gap-3 border-t border-white/10 py-1.5">
              <span className="font-mono text-xs">{row.userId}</span>
              <span>{row.day} {th ? thaiMonths[row.month - 1] : new Date(Date.UTC(2000, row.month - 1, 1)).toLocaleString('en', { month: 'short' })} · {row.inDays === 0 ? t('วันนี้', 'today') : t(`อีก ${row.inDays} วัน`, `in ${row.inDays} days`)}</span>
            </li>)}</ul>}
        </section>
      </div>
    </section>

    <section className="grid min-w-0 gap-4 border-t border-white/10 pt-6" aria-labelledby="timed-heading">
      <div>
        <h3 id="timed-heading" className="text-lg font-semibold">{t('ยศชั่วคราว', 'Timed roles')}</h3>
        <p className="muted text-sm">{t('ให้ยศที่หมดอายุเอง เช่น VIP 30 วัน ทีมงานใช้ /temprole add หรือให้จากหน้านี้ Prism เช็คทุกไม่กี่นาทีและเอายศออกเมื่อหมดเวลา',
          'Give a role that ends by itself, such as VIP for 30 days. Staff use /temprole add, or give it here. Prism checks every few minutes and removes the role when time is up.')}</p>
      </div>
      <form onSubmit={event => { event.preventDefault(); void timedSave.save(timed) }} className="flex flex-wrap items-end gap-3">
        <Toggle label={t('เปิดคำสั่ง /temprole', 'Turn on /temprole')} checked={timed.enabled} onChange={enabled => { setTimedDraft({ enabled }); timedSave.setResult(null) }}
          hint={t('Discord แสดงคำสั่งนี้เฉพาะคนที่มีสิทธิ์ Manage Roles', 'Discord shows the command only to people with Manage Roles.')} />
        <SaveButton busy={timedSave.busy} disabled={!data.databaseAvailable} label={t('บันทึก', 'Save')} />
      </form>
      {timedSave.result && <Notice tone={tone(timedSave.result)}>{timedSave.result.text}</Notice>}
      {!(data.manageRoles.you && data.manageRoles.prism) && <Notice tone="warn">{t('คุณและ Prism ต้องมีสิทธิ์ Manage Roles จึงจะให้ยศชั่วคราวได้', 'You and Prism both need Manage Roles to give timed roles.')}</Notice>}
      <form onSubmit={submitGrant} className="panel grid min-w-0 gap-4 md:grid-cols-2">
        <fieldset disabled={acting || !data.databaseAvailable} className="contents">
          <IdField label={t('ID สมาชิก', 'Member ID')} value={grant.userId} onChange={userId => setGrant({ ...grant, userId })}
            hint={t('ใน Discord เปิด Developer Mode แล้วคลิกขวาที่ชื่อ → Copy User ID', 'In Discord, turn on Developer Mode, then right-click the name → Copy User ID.')} />
          <SelectField label={t('ยศ', 'Role')} value={grant.roleId} empty={t('เลือกยศ', 'Choose a role')} options={roleOptions(data.roles, true)} onChange={roleId => setGrant({ ...grant, roleId })} />
          <NumberField label={t('จำนวนวัน', 'Days')} value={grant.days} range={[0, 365]} onChange={days => setGrant({ ...grant, days })} />
          <NumberField label={t('ชั่วโมงเพิ่ม', 'Extra hours')} value={grant.hours} range={[0, 23]} onChange={hours => setGrant({ ...grant, hours })} />
          <button className="button button-primary min-h-11 w-fit" type="submit" disabled={!grant.roleId || grant.days * 24 + grant.hours < 1}>{acting ? t('กำลังให้ยศ…', 'Giving…') : t('ให้ยศชั่วคราว', 'Give timed role')}</button>
        </fieldset>
      </form>
      {actionResult && <Notice tone={tone(actionResult)}>{actionResult.text}</Notice>}
      {data.running.length === 0 ? <p className="muted text-sm">{t('ไม่มียศชั่วคราวที่กำลังทำงาน', 'No timed roles are running.')}</p>
        : <ul className="grid gap-2">{data.running.map(row => <li key={row.userId + row.roleId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 p-3 text-sm">
          <span className="grid gap-0.5">
            <span><span className="font-mono text-xs">{row.userId}</span> · {roleName(row.roleId)}</span>
            <span className="muted text-xs">{t('หมดอายุ', 'Ends')} {dateFormat.format(new Date(row.expiresAt))}{row.lastError ? ' · ' + row.lastError : ''}</span>
          </span>
          <button className="button min-h-11" type="button" disabled={acting} onClick={() => void act({ action: 'revoke', userId: row.userId, roleId: row.roleId }, t('เอายศออกแล้ว', 'Role removed.'))}>
            {t('เอาออกตอนนี้', 'Remove now')}
          </button>
        </li>)}</ul>}
    </section>
  </div>
}
