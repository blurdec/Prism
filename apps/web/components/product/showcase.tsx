'use client'
import { useState } from 'react'
import { Activity, Boxes, Headphones, LayoutDashboard, Ticket } from 'lucide-react'
import { useLocale } from '@/components/i18n/locale-provider'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { MusicPlayer } from '@/components/demo/music-player'
import { Decorator } from '@/components/demo/decorator'
import type { DashboardData } from '@/types/dashboard'
import { copy } from '@/lib/product'

const panels = [
  { id: 'overview', label: copy('ภาพรวม', 'Overview'), icon: LayoutDashboard },
  { id: 'music', label: copy('ตั้งค่าเพลง', 'Music'), icon: Headphones },
  { id: 'tickets', label: copy('ทิกเก็ต', 'Tickets'), icon: Ticket },
  { id: 'rooms', label: copy('จัดห้อง', 'Rooms'), icon: Boxes },
  { id: 'analytics', label: copy('สถิติ', 'Analytics'), icon: Activity },
] as const

export function ProductShowcase({ stats, settings, guildId }: {
  stats: NonNullable<DashboardData['stats']>
  settings: NonNullable<DashboardData['settings']>
  guildId: string
}) {
  const locale = useLocale()
  const [active, setActive] = useState<(typeof panels)[number]['id']>('overview')
  const metrics = [
    { label: copy('สมาชิกที่มี XP', 'Members with XP'), value: stats.membersWithXp },
    { label: copy('ทิกเก็ตเปิดอยู่', 'Open tickets'), value: stats.openTickets },
    { label: copy('การ์ดสะสม', 'Cards collected'), value: stats.ownedCards },
  ]
  return <div className="product-console">
    <div className="product-console-top"><span>Prism / {copy('เซิร์ฟเวอร์ตัวอย่าง', 'Example server')[locale]}</span><strong>{copy('ข้อมูลจำลอง', 'Demo data')[locale]}</strong></div>
    <div className="product-console-tabs" role="group" aria-label={copy('เลือกส่วนของแดชบอร์ด', 'Dashboard sections')[locale]}>
      {panels.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={active === id} aria-controls="product-dashboard-panel" onClick={() => setActive(id)}><Icon size={16} aria-hidden />{label[locale]}</button>)}
    </div>
    <div className="product-console-panel" id="product-dashboard-panel" role="region" aria-label={panels.find(({ id }) => id === active)?.label[locale]}>
      {active === 'overview' && <div className="product-overview">
        <h3>{copy('ภาพรวมเซิร์ฟเวอร์', 'Server overview')[locale]}</h3>
        <p>{copy('ตัวเลขชุดนี้เป็นข้อมูลจำลองสำหรับทดลองใช้แดชบอร์ด', 'These sample figures illustrate the dashboard layout.')[locale]}</p>
        <dl>{metrics.map(({ label, value }) => <div key={label.en}><dt>{label[locale]}</dt><dd>{value ?? '—'}</dd></div>)}</dl>
      </div>}
      {active === 'music' && <div className="product-preview-stack"><GuildSettings guildId={guildId} settings={settings} feature="music" preview /><MusicPlayer /></div>}
      {active === 'tickets' && <div className="product-preview-stack"><GuildSettings guildId={guildId} settings={settings} feature="tickets" preview /><TranscriptDemo /></div>}
      {active === 'rooms' && <Decorator />}
      {active === 'analytics' && <ActivityChart stats={stats} />}
    </div>
  </div>
}
