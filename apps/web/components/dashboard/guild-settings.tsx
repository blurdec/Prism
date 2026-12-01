'use client'

import { Save } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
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
  const storageKey = `neon:dashboard:${guildId}:${feature}`
  const defaults = initialValues(settings, feature, preview)
  const [stored, setStored] = useState<Values | null>(null)
  const [savedSettings, setSavedSettings] = useState(settings)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const values = stored ? { ...defaults, ...stored } : defaults

  useEffect(() => {
    if (!preview) return
    try {
      const content: unknown = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
      if (content && typeof content === 'object' && !Array.isArray(content)) {
        const strings = Object.entries(content).filter((pair): pair is [string, string] => typeof pair[1] === 'string')
        setStored(Object.fromEntries(strings))
      }
    } catch {
      setStored(null)
    }
  }, [preview, storageKey])

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const submitted = new FormData(event.currentTarget)
    if (!preview) {
      const checked = (key: string) => submitted.has(key)
      const id = (key: string) => String(submitted.get(key) ?? '').trim() || null
      const candidate: Partial<Settings> = feature === 'music'
        ? { musicEnabled: checked('enabled'), djRoleId: id('djRoleId') }
        : feature === 'tickets'
          ? { ticketEnabled: checked('enabled'), moderationLogChannelId: id('logChannelId') }
          : { xpEnabled: checked('enabled'), levelNotifications: checked('levelNotifications') }
      const changes = Object.fromEntries(Object.entries(candidate).filter(([key, value]) => savedSettings[key as keyof Settings] !== value))
      if (Object.keys(changes).length === 0) {
        setMessage('ไม่มีการเปลี่ยนแปลงให้บันทึก')
        return
      }
      setSaving(true)
      try {
        const response = await fetch('/api/dashboard/settings', {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ guildId, changes }),
        })
        const result: { settings?: Settings; error?: string } = await response.json()
        if (!response.ok || !result.settings) {
          setMessage(result.error || 'บันทึกการตั้งค่าไม่สำเร็จ ลองอีกครั้ง')
          return
        }
        setSavedSettings(result.settings)
        setMessage('บันทึกการตั้งค่าเซิร์ฟเวอร์แล้ว')
        router.refresh()
      } catch {
        setMessage('บันทึกการตั้งค่าไม่สำเร็จ ลองอีกครั้ง')
      } finally {
        setSaving(false)
      }
      return
    }
    const config = Object.fromEntries(Object.keys(defaults).map(key => [key, String(submitted.get(key) ?? '')]))
    try {
      localStorage.setItem(storageKey, JSON.stringify(config))
      setMessage('บันทึกการตั้งค่าพรีวิวในเบราว์เซอร์นี้แล้ว')
    } catch {
      setMessage('เบราว์เซอร์นี้จัดเก็บการตั้งค่าไม่ได้')
    }
  }

  function idInput(name: string, placeholder: string, disabled = false) {
    return <input className="field w-full disabled:opacity-70" name={name} defaultValue={values[name]} placeholder={placeholder} inputMode="numeric" pattern="[1-9][0-9]{0,19}" maxLength={20} title="ใช้ตัวเลข Discord ID สูงสุด 20 หลัก" disabled={disabled} />
  }

  function numberInput(name: string, min: number, max: number) {
    return <input className="field w-full disabled:opacity-70" type="number" name={name} defaultValue={values[name]} min={min} max={max} placeholder="ยังไม่มีข้อมูล" disabled={!preview} />
  }

  return (
    <form onSubmit={save} onChange={() => setMessage('')} className="rounded-xl border border-white/10 bg-black/25 p-4 sm:p-5">
      <p className="muted mb-3 text-sm">{preview ? 'ลองแก้การตั้งค่าและบันทึกเฉพาะในเบราว์เซอร์นี้' : 'บันทึกค่าของเซิร์ฟเวอร์ การทำงานใน Discord จะเริ่มเมื่อเชื่อมต่อ Worker'}</p>
      <fieldset key={stored ? 'stored' : 'initial'} disabled={saving} className="min-w-0 space-y-4 disabled:opacity-80">
        <legend className="sr-only">การตั้งค่า{feature === 'music' ? 'เพลง' : feature === 'economy' ? 'เครดิตและเลเวล' : 'ทิกเก็ตและบันทึก'}</legend>
        {feature === 'music' && (
          <>
            <Toggle label="เปิดใช้งานเพลง" name="enabled" checked={values.enabled === 'on'} />
            <InputField label="ID ของ DJ Role">{idInput('djRoleId', 'ระบุ ID ของบทบาทใน Discord')}</InputField>
            <p className="muted text-xs leading-relaxed">เมื่อกำหนด DJ Role การควบคุมเพลงต้องใช้บทบาทนี้และอยู่ในห้องเสียง</p>
          </>
        )}
        {feature === 'economy' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="คูลดาวน์ /daily (ชั่วโมง)">{numberInput('dailyCooldown', 1, 168)}</InputField>
              <InputField label="รางวัล /daily (เครดิต)">{numberInput('dailyReward', 1, 1_000_000)}</InputField>
              <InputField label="คูลดาวน์ /work (นาที)">{numberInput('workCooldown', 1, 1440)}</InputField>
              <InputField label="รางวัล /work (เครดิต)">{numberInput('workReward', 1, 1_000_000)}</InputField>
              <InputField label="ราคาสุ่มการ์ด (เครดิต)">{numberInput('gachaPrice', 1, 1_000_000)}</InputField>
            </div>
            <div className="border-t border-white/10 pt-3">
              <Toggle label="เปิด XP จากแชต" name="enabled" checked={values.enabled === 'on'} />
              <Toggle label="แจ้งเตือนเมื่อสมาชิกเลเวลอัป" name="levelNotifications" checked={values.levelNotifications === 'on'} />
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="เลเวลที่ได้รับ Auto-Role">{numberInput('level', 1, 1000)}</InputField>
              <InputField label="ID ของ Auto-Role">{idInput('autoRoleId', 'ระบุ ID ของบทบาทใน Discord', !preview)}</InputField>
            </div>
            {!preview && <p className="muted text-xs leading-relaxed">คูลดาวน์เครดิตใช้ค่าที่กำหนดในฐานข้อมูล การตั้งรางวัล ราคาสุ่ม และ Auto-Role ยังอยู่ในพรีวิว</p>}
          </>
        )}
        {feature === 'tickets' && (
          <>
            <Toggle label="เปิดใช้งานทิกเก็ต" name="enabled" checked={values.enabled === 'on'} />
            <div className="grid gap-4 sm:grid-cols-2">
              <InputField label="ID ของ Support Role">{idInput('supportRoleId', 'ระบุ ID ของบทบาททีมงาน', !preview)}</InputField>
              <InputField label="ID ของห้องบันทึกการดูแล">{idInput('logChannelId', 'ระบุ ID ของห้องใน Discord')}</InputField>
            </div>
            {!preview && <p className="muted text-xs leading-relaxed">การตั้ง Support Role ยังอยู่ในพรีวิว</p>}
          </>
        )}
      </fieldset>
      <button type="submit" className="button mt-5 min-h-11" disabled={saving}><Save aria-hidden="true" size={16} /> {saving ? 'กำลังบันทึก' : preview ? 'บันทึกการตั้งค่าพรีวิว' : 'บันทึกการตั้งค่า'}</button>
      <p className="mt-2 text-sm text-cyan-100" role="status">{message}</p>
    </form>
  )
}
