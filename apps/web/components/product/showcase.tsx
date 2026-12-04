'use client'
import { useMemo, useState } from 'react'
import { Activity, Boxes, Headphones, LayoutDashboard, Ticket } from 'lucide-react'
import { useLocale } from '@/components/i18n/locale-provider'
import { ActivityChart } from '@/components/dashboard/activity-chart'
import { GuildSettings } from '@/components/dashboard/guild-settings'
import { TranscriptDemo } from '@/components/dashboard/transcript-demo'
import { auditEventLabel, GuildSection } from '@/components/dashboard/guild-details'
import styles from '@/components/dashboard/dashboard.module.css'
import { MusicPlayer } from '@/components/demo/music-player'
import { Decorator } from '@/components/demo/decorator'
import { TabBar } from '@/components/demo/tab-bar'
import type { DashboardData } from '@/types/dashboard'
import { copy } from '@/lib/product'

const panels = [
  { id: 'overview', label: copy('ภาพรวม', 'Overview'), Icon: LayoutDashboard },
  { id: 'music', label: copy('เพลง', 'Music'), Icon: Headphones },
  { id: 'tickets', label: copy('ทิกเก็ต', 'Tickets'), Icon: Ticket },
  { id: 'rooms', label: copy('จัดห้อง', 'Rooms'), Icon: Boxes },
  { id: 'analytics', label: copy('สถิติ', 'Analytics'), Icon: Activity },
] as const
type PanelId = (typeof panels)[number]['id']

type Stats = NonNullable<DashboardData['stats']>

function Overview({ stats, serverName }: { stats: Stats; serverName: string }) {
  const locale = useLocale()
  const { number, time } = useMemo(() => ({
    number: new Intl.NumberFormat(locale),
    time: new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: 'Asia/Bangkok' }),
  }), [locale])
  const metrics = [
    [copy('สมาชิกที่มี XP', 'Members with XP'), stats.membersWithXp],
    [copy('ทิกเก็ตที่เปิดอยู่', 'Open tickets'), stats.openTickets],
    [copy('แจ้งเตือนไลฟ์', 'Live alerts'), stats.activeAlerts],
    [copy('กระเป๋าเครดิต', 'Credit wallets'), stats.wallets],
  ] as const
  return <section aria-labelledby="demo-overview-title" className={`panel ${styles.consolePanel}`}>
    <h3 id="demo-overview-title" className="flex items-center gap-2 text-xl font-semibold"><LayoutDashboard size={20} aria-hidden className="shrink-0 text-cyan-200" />{serverName}</h3>
    <dl className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-4">
      {metrics.map(([label, value]) => <div key={label.en} className="rounded-lg border border-white/10 bg-white/3 px-3 py-3 sm:px-4">
        <dt className="muted text-sm">{label[locale]}</dt>
        <dd className="mt-1 font-mono text-xl font-semibold tabular-nums sm:text-2xl">{number.format(Number(value))}</dd>
      </div>)}
    </dl>
    <h4 className="mt-6 text-sm font-semibold">{copy('กิจกรรมล่าสุด', 'Recent activity')[locale]}</h4>
    <ul className="mt-1 divide-y divide-white/10">
      {stats.activity.map(entry => <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm">
        <span className="min-w-0 break-words">{entry.label ?? auditEventLabel(entry.eventType, locale)}</span>
        <time className="muted text-xs tabular-nums" dateTime={entry.createdAt}>{time.format(new Date(entry.createdAt))}</time>
      </li>)}
    </ul>
  </section>
}

export function ProductShowcase({ stats, settings, guildId, serverName }: {
  stats: Stats
  settings: NonNullable<DashboardData['settings']>
  guildId: string
  serverName: string
}) {
  const locale = useLocale()
  const [active, setActive] = useState<PanelId>('overview')
  return <>
    <TabBar tabs={panels.map(({ id, label, Icon }) => ({ id, label: label[locale], Icon }))} active={active} onSelect={setActive} label={copy('ส่วนของแดชบอร์ด', 'Dashboard sections')[locale]} idPrefix="showcase" className="mb-4" fill />
    {panels.map(({ id }) => <div key={id} id={`showcase-panel-${id}`} role="tabpanel" aria-labelledby={`showcase-tab-${id}`} tabIndex={-1} hidden={id !== active} className="grid gap-4">
      {id === 'overview' && <Overview stats={stats} serverName={serverName} />}
      {id === 'music' && <>
        <GuildSection id="demo-music" title={copy('ตั้งค่าเพลง', 'Music settings')[locale]} description={copy('ตั้งค่าเพลงและ DJ Role การเล่นในห้องเสียงต้องใช้ Voice Worker', 'Configure music settings and the DJ role. Voice playback requires the Voice Worker.')[locale]} icon={Headphones}>
          <GuildSettings guildId={guildId} settings={settings} feature="music" preview />
        </GuildSection>
        <MusicPlayer active={active === 'music'} />
      </>}
      {id === 'tickets' && <GuildSection id="demo-tickets" title={copy('ทิกเก็ตช่วยเหลือ', 'Support tickets')[locale]} description={copy('เลือกทีมที่ดูแลทิกเก็ตและห้องบันทึก แล้วลองดาวน์โหลดประวัติตัวอย่าง', 'Choose the support role and log channel, then try a sample transcript.')[locale]} icon={Ticket}>
        <GuildSettings guildId={guildId} settings={settings} feature="tickets" preview />
        <TranscriptDemo />
      </GuildSection>}
      {id === 'rooms' && <Decorator active={active === 'rooms'} />}
      {id === 'analytics' && <ActivityChart stats={stats} />}
    </div>)}
  </>
}
