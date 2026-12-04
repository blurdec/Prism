'use client'

import { BarChart3, CalendarDays, ChevronDown, Coins, Gamepad2, Headphones, Ticket } from 'lucide-react'
import { useMemo, useState, type CSSProperties } from 'react'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import type { DashboardData } from '@/types/dashboard'
import styles from './dashboard.module.css'

type Stats = NonNullable<DashboardData['stats']>

const metrics = {
  credits: { icon: Coins, title: { th: 'เครดิต', en: 'Credits' }, chartTitle: { th: 'รายการเคลื่อนไหวเครดิต', en: 'Credit transactions' }, color: '#818cf8', unit: { th: 'รายการ', en: 'transactions' } },
  games: { icon: Gamepad2, title: { th: 'เกม', en: 'Games' }, chartTitle: { th: 'รอบเกมที่เริ่มเล่น', en: 'Games started' }, color: '#c4b5fd', unit: { th: 'รอบ', en: 'rounds' } },
  tracks: { icon: Headphones, title: { th: 'เพลง', en: 'Music' }, chartTitle: { th: 'เพลงที่เล่น', en: 'Tracks played' }, color: '#67e8f9', unit: { th: 'เพลง', en: 'tracks' } },
  tickets: { icon: Ticket, title: { th: 'ทิกเก็ต', en: 'Tickets' }, chartTitle: { th: 'ทิกเก็ตที่สร้าง', en: 'Tickets created' }, color: '#6ee7b7', unit: { th: 'ทิกเก็ต', en: 'tickets' } },
} as const

type Metric = keyof typeof metrics
const metricKeys = Object.keys(metrics) as Metric[]

export function ActivityChart({ stats }: { stats: Stats }) {
  const [selected, setSelected] = useState<Metric>('credits')
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const { number, compactNumber, weekday, dateLabel } = useMemo(() => ({
    number: new Intl.NumberFormat(locale),
    compactNumber: new Intl.NumberFormat(locale, { notation: 'compact' }),
    weekday: new Intl.DateTimeFormat(locale, { weekday: 'short', timeZone: 'UTC' }),
    dateLabel: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }),
  }), [locale])
  const series = stats.activityLast7Days
  const metric = metrics[selected]
  const values = series.map(day => day[selected])
  const max = Math.max(1, ...values.map(value => value ?? 0))
  const counts = Object.fromEntries(metricKeys.map(key => {
    const daily = series.map(point => point[key])
    return [key, daily.some(value => value !== null) ? daily.reduce<number>((total, value) => total + (value ?? 0), 0) : null]
  })) as Record<Metric, number | null>

  return (
    <section id="overview" aria-labelledby="overview-title" className={`panel ${styles.consolePanel} ${styles.chart} scroll-mt-24 overflow-hidden`}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 pb-4 pt-5 sm:px-6">
        <h2 id="overview-title" className="flex items-center gap-2 text-xl font-semibold"><BarChart3 size={20} aria-hidden="true" className="shrink-0 text-cyan-200" /> {t('ภาพรวมกิจกรรม', 'Activity overview')}</h2>
        <p className="muted flex items-center gap-2 text-xs"><CalendarDays size={14} aria-hidden="true" /> {t('7 วันล่าสุด (เวลาไทย)', 'Last 7 days (Bangkok time)')}</p>
      </div>
      <div className="grid grid-cols-2 gap-2 px-4 sm:grid-cols-4 sm:px-6" role="group" aria-label={t('เลือกประเภทกิจกรรม', 'Choose an activity metric')}>
        {metricKeys.map(key => {
          const { icon: Icon, title } = metrics[key]
          const count = counts[key]
          return (
            <button
              key={key}
              type="button"
              aria-pressed={selected === key}
              onClick={() => setSelected(key)}
              className={`min-h-23 cursor-pointer rounded-lg border px-3 py-3 text-left [-webkit-tap-highlight-color:transparent] transition-[color,background-color,border-color,scale] duration-160 ease-out active:scale-[0.97] motion-reduce:active:scale-100 sm:px-4 ${selected === key ? 'border-cyan-300/40 bg-indigo-400/12 shadow-[0_0_24px_rgba(99,102,241,0.12)]' : 'border-white/10 bg-white/3 hover:border-white/20 hover:bg-white/7'}`}
            >
              <span className={`flex items-center gap-2 text-sm ${selected === key ? 'text-cyan-100' : 'muted'}`}><Icon size={16} aria-hidden="true" className="shrink-0" /> {title[locale]}</span>
              <span className="mt-1 block font-mono text-xl font-semibold tabular-nums sm:text-2xl">{count === null ? <span className="font-sans text-sm font-medium">{t('ยังไม่มีข้อมูล', 'No data yet')}</span> : number.format(count)}</span>
            </button>
          )
        })}
      </div>
      <div className="px-4 py-5 sm:px-6" aria-live="polite">
        {counts[selected] === null ? (
          <p className="muted grid min-h-40 place-items-center rounded-lg border border-dashed border-white/15 p-5 text-center text-sm">{t('ยังไม่มีข้อมูลในช่วงนี้', 'No data is available for this period.')}</p>
        ) : (
          <figure>
            <figcaption className="mb-3 flex items-center gap-2 text-sm font-medium"><span aria-hidden="true" className="size-2 rounded-sm" style={{ backgroundColor: metric.color }} /> {metric.chartTitle[locale]} ({metric.unit[locale]})</figcaption>
            <div aria-hidden="true" className={`${styles.plot} grid min-h-44 grid-cols-7 gap-1.5 rounded-lg border border-white/10 px-2 pb-2 pt-5 sm:gap-3 sm:px-4`} style={{ '--bar-color': metric.color } as CSSProperties}>
              {series.map(day => {
                const date = new Date(day.date)
                const amount = day[selected]
                return (
                  <div key={day.date} className="flex min-w-0 flex-col items-center justify-end gap-1">
                    <span className="muted font-mono text-[10px] tabular-nums sm:text-xs">{amount === null ? '–' : compactNumber.format(amount)}</span>
                    <span className={styles.bar} style={{ height: `${amount ? Math.max(4, (amount / max) * 106) : 2}px`, opacity: amount ? 1 : 0.3 }} />
                    <span className="muted truncate text-[10px] sm:text-xs">{weekday.format(date)}</span>
                  </div>
                )
              })}
            </div>
            {counts[selected] === 0 && <p className="muted mt-3 text-sm">{t('ยังไม่มีกิจกรรมประเภทนี้ใน 7 วันล่าสุด', 'No activity for this metric in the last 7 days.')}</p>}
            <details className="group mt-4 text-sm">
              <summary className="muted flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 [&::-webkit-details-marker]:hidden">{t('ดูตัวเลขรายวัน', 'View daily totals')}<ChevronDown size={15} aria-hidden="true" className="transition-transform duration-200 group-open:rotate-180" /></summary>
              <table className="mt-2 w-full text-left text-sm">
                <thead><tr className="border-b border-white/15"><th scope="col" className="pb-2">{t('วันที่', 'Date')}</th><th scope="col" className="pb-2 text-right">{metric.unit[locale]}</th></tr></thead>
                <tbody>
                  {series.map(day => <tr key={day.date} className="border-b border-white/10"><th scope="row" className="py-2 font-normal">{dateLabel.format(new Date(day.date))}</th><td className="py-2 text-right tabular-nums">{day[selected] === null ? t('ยังไม่มีข้อมูล', 'No data yet') : number.format(day[selected])}</td></tr>)}
                </tbody>
              </table>
            </details>
          </figure>
        )}
      </div>
      <dl className="grid grid-cols-2 gap-4 border-t border-white/10 bg-white/3 px-4 py-4 sm:grid-cols-4 sm:px-6">
        {[
          [t('ยอดเครดิตคงเหลือ', 'Total credit balance'), stats.credits], [t('สมาชิกที่ได้รับ XP', 'Members with XP'), stats.membersWithXp], [t('การ์ดที่สะสม', 'Cards collected'), stats.ownedCards], [t('ทิกเก็ตที่เปิดอยู่', 'Open tickets'), stats.openTickets],
        ].map(([label, value]) => <div key={label} className="min-w-0"><dt className="muted text-xs">{label}</dt><dd className="mt-1 break-words font-mono text-base font-semibold tabular-nums">{value && /^\d+$/.test(value) ? number.format(BigInt(value)) : value}</dd></div>)}
      </dl>
    </section>
  )
}
