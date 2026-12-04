'use client'
import { useState } from 'react'
import { Activity, Boxes, Headphones, Ticket } from 'lucide-react'
import { useLocale } from '@/components/i18n/locale-provider'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { MusicPlayer } from '@/components/demo/music-player'
import { Decorator } from '@/components/demo/decorator'
import type { DashboardData } from '@/types/dashboard'
import { copy } from '@/lib/product'

const panels = [
  { id: 'analytics', label: copy('สถิติ', 'Analytics'), icon: Activity },
  { id: 'music', label: copy('ตั้งค่าเพลง', 'Music'), icon: Headphones },
  { id: 'tickets', label: copy('ทิกเก็ต', 'Tickets'), icon: Ticket },
  { id: 'rooms', label: copy('จัดห้อง', 'Rooms'), icon: Boxes },
] as const

export function ProductShowcase({ stats, settings, guildId }: {
  stats: NonNullable<DashboardData['stats']>
  settings: NonNullable<DashboardData['settings']>
  guildId: string
}) {
  const locale = useLocale()
  const [active, setActive] = useState<(typeof panels)[number]['id']>('analytics')
  return <div className="product-showcase">
    <div className="product-showcase-bar">
      <div className="product-showcase-tabs" role="group" aria-label={copy('เลือกส่วนของแดชบอร์ด', 'Dashboard sections')[locale]}>
        {panels.map(({ id, label, icon: Icon }) => <button type="button" key={id} aria-pressed={active === id} aria-controls="product-dashboard-panel" onClick={() => setActive(id)}><Icon size={16} aria-hidden />{label[locale]}</button>)}
      </div>
      <p>{copy('เซิร์ฟเวอร์ตัวอย่าง', 'Sample server')[locale]}</p>
    </div>
    <div className="product-preview-stack" id="product-dashboard-panel" role="region" aria-label={panels.find(({ id }) => id === active)?.label[locale]}>
      {active === 'analytics' && <ActivityChart stats={stats} />}
      {active === 'music' && <><GuildSettings guildId={guildId} settings={settings} feature="music" preview /><MusicPlayer /></>}
      {active === 'tickets' && <><GuildSettings guildId={guildId} settings={settings} feature="tickets" preview /><TranscriptDemo /></>}
      {active === 'rooms' && <Decorator />}
    </div>
  </div>
}
