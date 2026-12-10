'use client'

import { MessageVariablePicker } from './message-variable-picker'

import { useState, type FormEvent } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { toolLimits, type PartnerSettings } from '@/lib/community/settings'
import { partnerEmbed } from '@/lib/community/partners'
import { ColorField, LoadState, Notice, SaveButton, SelectField, TextField, Toggle, useDashboardData, useModuleSave } from './form-kit'

const endpoint = '/api/dashboard/partners'
type Loaded = {
  settings: PartnerSettings; databaseAvailable: boolean
  board: { staffId: string; name: string | null; week: number; total: number }[]
  channels: { id: string; name: string }[]; roles: { id: string; name: string }[]
}

/** /partner: staff log a partnership, Prism posts a thank-you and keeps weekly and total counts per staff member. */
export function PartnersPanel({ guildId }: { guildId: string }) {
  const th = useLocale() === 'th'
  const t = (thai: string, english: string) => th ? thai : english
  const [reload, setReload] = useState(0)
  const [draft, setDraft] = useState<PartnerSettings | null>(null)
  const { data, error } = useDashboardData<Loaded>(endpoint + '?' + new URLSearchParams({ guildId }), reload)
  const { busy, result, setResult, save } = useModuleSave<PartnerSettings>(endpoint, guildId, 'partners', saved => setDraft(saved))
  if (!data || error) return <LoadState error={error} retry={() => setReload(value => value + 1)} />
  const settings = draft ?? data.settings
  const update = (patch: Partial<PartnerSettings>) => { setDraft({ ...settings, ...patch }); setResult(null) }
  const sample = { partner: 'Sweet Bunny Shop', contactId: '1', staffId: '0' }
  const counts = { week: 3, total: 27 }
  const preview = partnerEmbed(settings, sample, counts)
  const showSample = (text: string) => text.replaceAll('<@0>', '@Nina').replaceAll('<@1>', '@Alex')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void save(settings)
  }

  return <div className="grid min-w-0 items-start gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
    <form onSubmit={submit} className="panel grid min-w-0 gap-4">
      <Notice>{t('ทีมงานพิมพ์ /partner แล้วใส่ชื่อเซิร์ฟเวอร์พาร์ทเนอร์ Prism จะโพสต์ข้อความขอบคุณในห้องที่เลือก พร้อมยอดสัปดาห์นี้และยอดรวมของคนนั้น',
        'Staff type /partner with the partner server’s name. Prism posts a thank-you in the chosen channel with that staff member’s count this week and in total.')}</Notice>
      <fieldset disabled={busy} className="grid gap-4">
        <Toggle label={t('เปิดตัวนับพาร์ทเนอร์', 'Turn on the partner counter')} checked={settings.enabled} onChange={enabled => update({ enabled })} />
        <SelectField label={t('ห้องพาร์ทเนอร์', 'Partner channel')} value={settings.channelId} empty={t('เลือกห้อง', 'Choose a channel')} onChange={channelId => update({ channelId })}
          options={data.channels.map(channel => ({ id: channel.id, label: '#' + channel.name }))} />
        <SelectField label={t('ยศทีมงาน (ไม่บังคับ)', 'Staff role (optional)')} value={settings.staffRoleId} empty={t('เฉพาะผู้จัดการเซิร์ฟเวอร์', 'Server managers only')} onChange={staffRoleId => update({ staffRoleId })}
          options={data.roles.map(role => ({ id: role.id, label: role.name }))}
          hint={t('คนที่มียศนี้หรือมีสิทธิ์ Manage Server ใช้ /partner ได้ Discord ซ่อนคำสั่งจากคนอื่นไว้ก่อน เปิดให้ยศนี้ได้ที่ Server Settings → Integrations → Prism', 'Members with this role or Manage Server can use /partner. Discord hides it from others until you allow the role in Server Settings → Integrations → Prism.')} />
        <TextField label={t('หัวข้อ', 'Title')} example="🤝 ขอบคุณสำหรับพาร์ทเนอร์" value={settings.title} max={toolLimits.partnerTitle} required={false} onChange={title => update({ title })} />
        <TextField label={t('ข้อความ', 'Message')} value={settings.message} max={toolLimits.partnerMessage} multiline rows={5} onChange={message => update({ message })} />
        <MessageVariablePicker
          fields={[
            { key: 'message', label: t('ข้อความ', 'Message'), value: settings.message, limit: toolLimits.partnerMessage },
            { key: 'title', label: t('หัวข้อ', 'Title'), value: settings.title, limit: toolLimits.partnerTitle },
          ]}
          variables={[
            { token: 'partner', label: t('ชื่อเซิร์ฟเวอร์พาร์ทเนอร์', 'Partner server name'), example: sample.partner },
            { token: 'staff', label: t('ทีมงานที่ส่งประกาศ', 'Staff member'), example: '@Nina' },
            { token: 'contact', label: t('ตัวแทนพาร์ทเนอร์', 'Partner representative'), example: '@Alex' },
            { token: 'week', label: t('จำนวนพาร์ทเนอร์สัปดาห์นี้', 'Partnerships this week'), example: String(counts.week) },
            { token: 'total', label: t('จำนวนพาร์ทเนอร์สะสม', 'Total partnerships'), example: String(counts.total) },
          ]}
          initialField="message"
          onInsert={(key, value) => update({ [key]: value })}
        />
        <ColorField label={t('สีแถบข้าง', 'Accent colour')} value={settings.color} onChange={color => update({ color })} />
        <TextField label={t('รูปแบนเนอร์ (ลิงก์ https ไม่บังคับ)', 'Banner image (https link, optional)')} example="https://example.com/partner.png" value={settings.image} max={500} required={false} onChange={image => update({ image })} />
        <SaveButton busy={busy} disabled={!data.databaseAvailable} label={t('บันทึก', 'Save')} />
      </fieldset>
      {result && <Notice tone={result.tone === 'ok' ? 'ok' : result.tone === 'warn' ? 'warn' : 'error'}>{result.text}</Notice>}
    </form>
    <div className="grid min-w-0 gap-4">
      <section className="panel min-w-0 space-y-3">
        <h3 className="font-semibold">{t('ตัวอย่าง', 'Preview')}</h3>
        <div className="space-y-2 rounded-md border-l-4 bg-[#13131b] p-3" style={{ borderLeftColor: settings.color }}>
          {preview.title && <p className="wrap-anywhere font-semibold">{showSample(preview.title)}</p>}
          <p className="whitespace-pre-wrap wrap-anywhere text-sm text-zinc-200">{showSample(preview.description)}</p>
          {/* eslint-disable-next-line @next/next/no-img-element -- any https picture the admin typed */}
          {preview.image && <img src={preview.image.url} alt="" referrerPolicy="no-referrer" className="max-h-60 w-full rounded object-cover outline outline-1 -outline-offset-1 outline-white/10" />}
        </div>
      </section>
      <section className="panel min-w-0 space-y-3">
        <h3 className="font-semibold">{t('ยอดของทีมงาน', 'Staff counts')}</h3>
        {data.board.length === 0 ? <p className="muted text-sm">{t('ยังไม่มีใครบันทึกพาร์ทเนอร์', 'No partners logged yet.')}</p>
          : <table className="w-full text-sm"><thead><tr className="muted text-left text-xs"><th className="py-1 font-normal">{t('ทีมงาน', 'Staff')}</th><th className="font-normal">{t('สัปดาห์นี้', 'This week')}</th><th className="font-normal">{t('ทั้งหมด', 'Total')}</th></tr></thead>
            <tbody>{data.board.map(row => <tr key={row.staffId} className="border-t border-white/10"><td className="py-1.5">{row.name ?? <span className="muted font-mono text-xs">{row.staffId}</span>}</td><td>{row.week}</td><td>{row.total}</td></tr>)}</tbody></table>}
        <p className="muted text-xs">{t('สัปดาห์เริ่มวันจันทร์ 00:00 เวลาไทย', 'Weeks start Monday 00:00 Bangkok time.')}</p>
      </section>
    </div>
  </div>
}
