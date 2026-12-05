'use client'

import { Save } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import type { DashboardData } from '@/types/dashboard'

type Settings = NonNullable<DashboardData['settings']>
type Feature = 'music' | 'economy' | 'tickets'
type Values = Record<string, string>

function InputField({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex min-w-0 flex-col gap-2 text-sm font-medium">{label}{children}</label>
}

function Toggle({ label, name, checked }: { label: string; name: string; checked: boolean }) {
  return <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name={name} defaultChecked={checked} className="size-4 accent-cyan-300" /> {label}</label>
}

function initialValues(settings: Settings, feature: Feature, preview: boolean): Values {
  if (feature === 'music') return { enabled: settings.musicEnabled ? 'on' : '', djRoleId: settings.djRoleId ?? '' }
  if (feature === 'tickets') return { enabled: settings.ticketEnabled ? 'on' : '', logChannelId: settings.moderationLogChannelId ?? '', supportRoleId: '' }
  return {
    enabled: settings.xpEnabled ? 'on' : '',
    levelNotifications: settings.levelNotifications ? 'on' : '',
    dailyCooldown: '24', workCooldown: '60',
    dailyReward: preview ? '100' : '', workReward: preview ? '40' : '',
    gachaPrice: preview ? '200' : '', level: preview ? '10' : '', autoRoleId: '',
  }
}

export function GuildSettings({ guildId, settings, feature, preview }: { guildId: string; settings: Settings; feature: Feature; preview: boolean }) {
  const router = useRouter()
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const storageKey = `prism:dashboard:${guildId}:${feature}`
  // Preview settings saved before the Prism rename; moved to storageKey on the next save.
  const legacyStorageKey = `neon:dashboard:${guildId}:${feature}`
  const defaults = initialValues(settings, feature, preview)
  const [stored, setStored] = useState<Values | null>(null)
  const [savedSettings, setSavedSettings] = useState(settings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const values = stored ? { ...defaults, ...stored } : defaults

  useEffect(() => {
    if (!preview) return
    try {
      const content: unknown = JSON.parse(localStorage.getItem(storageKey) ?? localStorage.getItem(legacyStorageKey) ?? 'null')
      if (content && typeof content === 'object' && !Array.isArray(content)) {
        const strings = Object.entries(content).filter((pair): pair is [string, string] => typeof pair[1] === 'string')
        setStored(Object.fromEntries(strings))
      }
    } catch {
      setStored(null)
    }
  }, [preview, storageKey, legacyStorageKey])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitted = new FormData(event.currentTarget)
    if (!preview) {
      const checked = (key: string) => submitted.has(key)
      const id = (key: string) => String(submitted.get(key) ?? '').trim() || null
      const candidate: Partial<Settings> = feature === 'music'
        ? { musicEnabled: checked('enabled') } // DJ role is not read by the worker yet, so the live form leaves it unchanged
        : feature === 'tickets'
          ? { ticketEnabled: checked('enabled'), moderationLogChannelId: id('logChannelId') }
          : { xpEnabled: checked('enabled'), levelNotifications: checked('levelNotifications') }
      const changes = Object.fromEntries(Object.entries(candidate).filter(([key, value]) => savedSettings[key as keyof Settings] !== value))
      if (Object.keys(changes).length === 0) {
        setMessage(t('ไม่มีการเปลี่ยนแปลงให้บันทึก', 'There are no changes to save.'))
        return
      }
      setSaving(true)
      try {
        const response = await fetch('/api/dashboard/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'Accept-Language': locale },
          body: JSON.stringify({ guildId, changes }),
        })
        const result: { settings?: Settings; error?: string } = await response.json()
        if (!response.ok || !result.settings) {
          setMessage(result.error || t('บันทึกการตั้งค่าไม่สำเร็จ ลองอีกครั้ง', 'Couldn’t save settings. Try again.'))
          return
        }
        setSavedSettings(result.settings)
        setMessage(t('บันทึกการตั้งค่าเซิร์ฟเวอร์แล้ว', 'Server settings saved.'))
        router.refresh()
      } catch {
        setMessage(t('บันทึกการตั้งค่าไม่สำเร็จ ลองอีกครั้ง', 'Couldn’t save settings. Try again.'))
      } finally {
        setSaving(false)
      }
      return
    }
    const config = Object.fromEntries(Object.keys(defaults).map(key => [key, String(submitted.get(key) ?? '')]))
    try {
      localStorage.setItem(storageKey, JSON.stringify(config))
      localStorage.removeItem(legacyStorageKey)
      setMessage(t('บันทึกการตั้งค่าพรีวิวในเบราว์เซอร์นี้แล้ว', 'Preview settings saved in this browser.'))
    } catch {
      setMessage(t('เบราว์เซอร์นี้จัดเก็บการตั้งค่าไม่ได้', 'Your browser couldn’t store the preview settings.'))
    }
  }

  function idInput(name: string, placeholder: string, disabled = false) {
    return <input className="field w-full disabled:opacity-70" name={name} defaultValue={values[name]} placeholder={placeholder} inputMode="numeric" pattern="[1-9][0-9]{0,19}" maxLength={20} title={t('ใช้ตัวเลข Discord ID สูงสุด 20 หลัก', 'Enter a Discord ID with up to 20 digits.')} disabled={disabled} />
  }

  function numberInput(name: string, min: number, max: number) {
    return <input className="field w-full disabled:opacity-70" type="number" name={name} defaultValue={values[name]} min={min} max={max} placeholder={t('ยังไม่มีข้อมูล', 'No data yet')} disabled={!preview} />
  }

  return (
    <form onSubmit={save} onChange={() => setMessage('')} className="rounded-xl border border-white/10 bg-black/25 p-4 sm:p-5">
      <p className="muted mb-3 text-sm">{preview ? t('ลองแก้การตั้งค่าและบันทึกเฉพาะในเบราว์เซอร์นี้', 'Try these settings and save your changes in this browser.') : t('บันทึกค่าของเซิร์ฟเวอร์ การทำงานใน Discord จะเริ่มเมื่อเชื่อมต่อ Worker', 'Save your server settings here. Prism applies them in Discord once the worker is connected.')}</p>
      <fieldset key={stored ? 'stored' : 'initial'} disabled={saving} className="min-w-0 space-y-4 disabled:opacity-80">
        <legend className="sr-only">{feature === 'music' ? t('การตั้งค่าเพลง', 'Music settings') : feature === 'economy' ? t('การตั้งค่าเครดิตและเลเวล', 'Credits and level settings') : t('การตั้งค่าทิกเก็ตและบันทึก', 'Ticket and activity log settings')}</legend>
        {feature === 'music' && (
          <>
            <Toggle label={t('เปิดใช้งานเพลง', 'Enable music')} name="enabled" checked={values.enabled === 'on'} />
            {!preview && <p className="muted text-xs leading-relaxed">{t('สวิตช์นี้เปิดการตรวจความพร้อมของ Music ในหน้า Setup & permissions ส่วน Music Worker จะเล่นเพลงในเซิร์ฟเวอร์ที่เจ้าของบอทใส่ไว้ใน PRISM_MUSIC_GUILD_IDS และใช้คำสั่งขึ้นต้นด้วย !prism (ตั้งที่ Worker)', 'This switch turns on the Music checks in Setup & permissions. The Music Worker plays in servers the bot owner lists in PRISM_MUSIC_GUILD_IDS, with commands that start with !prism (set on the worker).')}</p>}
            <InputField label={t('ID ของ DJ Role', 'DJ role ID')}>{idInput('djRoleId', t('ระบุ ID ของบทบาทใน Discord', 'Enter a Discord role ID'), !preview)}</InputField>
            <p className="muted text-xs leading-relaxed">{preview
              ? t('เมื่อกำหนด DJ Role การควบคุมเพลงต้องใช้บทบาทนี้และอยู่ในห้องเสียง', 'When set, members need this role and must be in a voice channel to control music.')
              : t('ยังไม่พร้อมใช้งาน: Music Worker ยังไม่อ่านค่า DJ Role ทุกคนในห้องเสียงควบคุมเพลงได้', 'Not available yet: the Music Worker doesn’t read a DJ role, so anyone in the voice channel can control music.')}</p>
          </>
        )}
        {feature === 'economy' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label={t('คูลดาวน์ /daily (ชั่วโมง)', '/daily cooldown (hours)')}>{numberInput('dailyCooldown', 1, 168)}</InputField>
              <InputField label={t('รางวัล /daily (เครดิต)', '/daily reward (credits)')}>{numberInput('dailyReward', 1, 1_000_000)}</InputField>
              <InputField label={t('คูลดาวน์ /work (นาที)', '/work cooldown (minutes)')}>{numberInput('workCooldown', 1, 1440)}</InputField>
              <InputField label={t('รางวัล /work (เครดิต)', '/work reward (credits)')}>{numberInput('workReward', 1, 1_000_000)}</InputField>
              <InputField label={t('ราคาสุ่มการ์ด (เครดิต)', 'Card draw price (credits)')}>{numberInput('gachaPrice', 1, 1_000_000)}</InputField>
            </div>
            <div className="border-t border-white/10 pt-3">
              <Toggle label={t('เปิด XP จากแชต', 'Enable chat XP')} name="enabled" checked={values.enabled === 'on'} />
              <Toggle label={t('แจ้งเตือนเมื่อสมาชิกเลเวลอัป', 'Announce level-ups')} name="levelNotifications" checked={values.levelNotifications === 'on'} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label={t('เลเวลที่ได้รับ Auto-Role', 'Level to award the auto-role')}>{numberInput('level', 1, 1000)}</InputField>
              <InputField label={t('ID ของ Auto-Role', 'Auto-role ID')}>{idInput('autoRoleId', t('ระบุ ID ของบทบาทใน Discord', 'Enter a Discord role ID'), !preview)}</InputField>
            </div>
            {!preview && <p className="muted text-xs leading-relaxed">{t('คูลดาวน์เครดิตใช้ค่าที่กำหนดในฐานข้อมูล การตั้งรางวัล ราคาสุ่ม และ Auto-Role ยังอยู่ในพรีวิว', 'Credit cooldowns use database values. Rewards, card draw prices, and auto-role settings are available in preview.')}</p>}
          </>
        )}
        {feature === 'tickets' && (
          <>
            <Toggle label={t('เปิดใช้งานทิกเก็ต', 'Enable tickets')} name="enabled" checked={values.enabled === 'on'} />
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label={t('ID ของ Support Role', 'Support role ID')}>{idInput('supportRoleId', t('ระบุ ID ของบทบาททีมงาน', 'Enter a support role ID'), !preview)}</InputField>
              <InputField label={t('ID ของห้องบันทึกการดูแล', 'Moderation log channel ID')}>{idInput('logChannelId', t('ระบุ ID ของห้องใน Discord', 'Enter a Discord channel ID'))}</InputField>
            </div>
            {!preview && <p className="muted text-xs leading-relaxed">{t('การตั้ง Support Role ยังอยู่ในพรีวิว', 'Support role settings are available in preview.')}</p>}
          </>
        )}
      </fieldset>
      <button type="submit" className="button mt-5 min-h-11" disabled={saving}><Save aria-hidden="true" size={16} /> {saving ? t('กำลังบันทึก', 'Saving…') : preview ? t('บันทึกการตั้งค่าพรีวิว', 'Save preview settings') : t('บันทึกการตั้งค่า', 'Save settings')}</button>
      <p className="mt-2 text-sm text-cyan-100" role="status">{message}</p>
    </form>
  )
}
