import { Check, CircleHelp, Crown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import type { DashboardData } from '@/types/dashboard'
import styles from './dashboard.module.css'

type Stats = NonNullable<DashboardData['stats']>

export function GuildSection({ id, title, description, icon: Icon, children }: { id: string; title: string; description: string; icon: LucideIcon; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`panel ${styles.consolePanel} scroll-mt-24 px-5 py-5 sm:px-6 sm:py-6`}>
      <header className="mb-5 flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg border border-indigo-300/20 bg-indigo-400/10 text-indigo-200"><Icon aria-hidden="true" size={19} /></span>
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-xl font-semibold">{title}</h2>
          <p className="muted mt-1.5 text-sm leading-relaxed">{description}</p>
        </div>
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

const auditLabels: Record<string, string> = {
  'ticket.opened': 'เปิดทิกเก็ต',
  'ticket.closed': 'ปิดทิกเก็ต',
  'ticket.claimed': 'รับทิกเก็ต',
  'dashboard.settings_updated': 'แก้ไขการตั้งค่าเซิร์ฟเวอร์',
  'music.started': 'เริ่มเล่นเพลง',
  'decorator.completed': 'จัดห้องตามเทมเพลต',
  'moderation.warn': 'แจ้งเตือนสมาชิก',
  'moderation.timeout': 'จำกัดสิทธิ์สมาชิกชั่วคราว',
}
const auditDate = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })

export function AuditList({ activity }: { activity: Stats['activity'] }) {
  return (
    <div className="rounded-xl border border-white/10 bg-black/25 p-4 sm:p-5">
      <h3 className="text-base font-semibold">บันทึกกิจกรรมล่าสุด</h3>
      {activity.length === 0 ? <p className="muted mt-2 text-sm">ยังไม่มีบันทึกสำหรับเซิร์ฟเวอร์นี้</p> : (
        <ul className="mt-2 divide-y divide-white/10">
          {activity.map(entry => (
            <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm">
              <span className="break-words">{entry.label ?? auditLabels[entry.eventType] ?? entry.eventType}</span>
              <time className="muted text-xs" dateTime={entry.createdAt}>{auditDate.format(new Date(entry.createdAt))}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ClubComparison() {
  const rows = [
    { name: 'เพลงและเพลย์ลิสต์', standard: 'การเล่นเพลงพื้นฐาน', club: 'เพลย์ลิสต์ขั้นสูงและเสียงคุณภาพสูง' },
    { name: 'เทมเพลตจัดเซิร์ฟเวอร์', standard: 'ชุดพื้นฐาน', club: 'เพิ่มธีมพิเศษ' },
    { name: 'เครดิตและ XP', standard: 'รางวัลพื้นฐาน', club: 'เพิ่มโบนัสรายวัน' },
    { name: 'แจ้งเตือนไลฟ์สด', standard: 'จํานวนช่องตามแผนพื้นฐาน', club: 'เพิ่มจำนวนช่องที่ติดตามได้' },
    { name: 'สถิติกิจกรรม', standard: 'สถิติช่วงล่าสุด', club: 'ดูสถิติย้อนหลังได้นานขึ้น' },
  ]
  return (
    <GuildSection id="club" title="Prism Club" description="เปรียบเทียบฟีเจอร์พื้นฐานกับสิทธิประโยชน์สำหรับสมาชิก Club" icon={Crown}>
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">เปรียบเทียบแผนพื้นฐานกับ Prism Club</caption>
        <thead>
          <tr className="border-b border-white/15">
            <th className="w-[43%] py-3 pr-2" scope="col">ฟีเจอร์</th>
            <th className="w-[25%] py-3 pr-2" scope="col">พื้นฐาน</th>
            <th className="w-[32%] py-3 text-cyan-200" scope="col">Prism Club</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(row => (
            <tr key={row.name} className="border-b border-white/10 align-top">
              <th scope="row" className="py-3 pr-2 font-medium">{row.name}</th>
              <td className="muted py-3 pr-2">{row.standard}</td>
              <td className="py-3 text-cyan-50"><span className="flex items-start gap-1.5"><Check size={15} aria-hidden="true" className="mt-0.5 hidden shrink-0 text-cyan-300 sm:block" />{row.club}</span></td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted flex items-start gap-2 text-sm"><CircleHelp size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> ตัวอย่างสิทธิประโยชน์ตามแผน การตรวจสิทธิ์สมาชิกผ่าน Discord รอเชื่อมต่อ Worker</p>
    </GuildSection>
  )
}
