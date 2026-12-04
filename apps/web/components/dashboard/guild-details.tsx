import { Check, CircleHelp, Crown, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { localize, type Locale, type Localized } from '@/lib/i18n'
import type { DashboardData } from '@/types/dashboard'
import styles from './dashboard.module.css'
import { MobileCollapse } from './mobile-collapse'

type Stats = NonNullable<DashboardData['stats']>

export function GuildSection({ id, title, description, children, compact = false, mobileSummary, primary = false }: {
  id: string; title: string; description: string; children: ReactNode
  /** Kept for callers; section headers no longer draw an icon tile. */
  icon: LucideIcon
  /** Tighter header on phones; the description is hidden below the `sm` breakpoint. */
  compact?: boolean
  /** When set, phones show this summary and keep the details collapsed until opened. */
  mobileSummary?: ReactNode
  /** The page's own section: the page header already shows the title, so render flat with the description as a lead. */
  primary?: boolean
}) {
  if (primary) {
    return (
      <section id={id} aria-label={title} className={`${styles.pageSection} scroll-mt-24`}>
        <p className={styles.pageLead}>{description}</p>
        <div className="space-y-5">{children}</div>
      </section>
    )
  }
  return (
    <section id={id} aria-labelledby={`${id}-title`} className={`panel ${styles.consolePanel} ${styles.card} scroll-mt-24`}>
      <header className={compact ? 'mb-3 sm:mb-4' : 'mb-4'}>
        <h2 id={`${id}-title`} className={styles.cardTitle}>{title}</h2>
        <p className={`${styles.cardDescription} ${compact ? 'max-sm:hidden' : ''}`}>{description}</p>
      </header>
      {mobileSummary === undefined ? <div className="space-y-4">{children}</div>
        : <MobileCollapse summary={mobileSummary} label={title}>{children}</MobileCollapse>}
    </section>
  )
}

const auditLabels: Record<string, Localized> = {
  'ticket.opened': { th: 'เปิดทิกเก็ต', en: 'Opened a ticket' },
  'ticket.closed': { th: 'ปิดทิกเก็ต', en: 'Closed a ticket' },
  'ticket.claimed': { th: 'รับทิกเก็ต', en: 'Claimed a ticket' },
  'dashboard.settings_updated': { th: 'แก้ไขการตั้งค่าเซิร์ฟเวอร์', en: 'Updated server settings' },
  'music.started': { th: 'เริ่มเล่นเพลง', en: 'Started playing music' },
  'decorator.completed': { th: 'จัดห้องตามเทมเพลต', en: 'Applied a channel template' },
  'moderation.warn': { th: 'แจ้งเตือนสมาชิก', en: 'Warned a member' },
  'moderation.timeout': { th: 'จำกัดสิทธิ์สมาชิกชั่วคราว', en: 'Timed out a member' },
  'moderation.timeout_removed': { th: 'ยกเลิกการจำกัดสิทธิ์ชั่วคราว', en: 'Removed a timeout' },
  'moderation.kick': { th: 'เตะสมาชิกออก', en: 'Kicked a member' },
  'moderation.ban': { th: 'แบนสมาชิก', en: 'Banned a member' },
  'raid.flagged': { th: 'ตรวจพบการเข้าที่มีความเสี่ยง', en: 'Flagged a high-risk join' },
  'raid.lockdown': { th: 'หยุดคำเชิญชั่วคราว', en: 'Paused server invites' },
  'raid.lockdown_lifted': { th: 'เปิดคำเชิญอีกครั้ง', en: 'Lifted the invite pause' },
  'raid.lockdown_failed': { th: 'หยุดคำเชิญอัตโนมัติไม่สำเร็จ', en: 'Automatic invite pause failed' },
  'autorole.failed': { th: 'ให้ยศอัตโนมัติไม่สำเร็จ', en: 'Auto role was not given' },
  'ticket.panel_posted': { th: 'เผยแพร่ปุ่มเปิดทิกเก็ต', en: 'Published the ticket panel' },
  'ticket.transcript_viewed': { th: 'เปิดดูบันทึกทิกเก็ต', en: 'Viewed a ticket transcript' },
  'community.poll': { th: 'โพสต์โพล', en: 'Posted a poll' },
  'community.event': { th: 'สร้างอีเวนต์', en: 'Created an event' },
  'giveaway.started': { th: 'เริ่มแจกของรางวัล', en: 'Started a giveaway' },
  'giveaway.ended': { th: 'สุ่มผู้ชนะแจกของรางวัล', en: 'Drew giveaway winners' },
  'giveaway.rerolled': { th: 'สุ่มผู้ชนะใหม่', en: 'Rerolled giveaway winners' },
  'giveaway.cancelled': { th: 'ยกเลิกการแจกของรางวัล', en: 'Cancelled a giveaway' },
  'levels.reward_failed': { th: 'ให้ยศรางวัลเลเวลไม่สำเร็จ', en: 'Level reward role was not given' },
  'rays.role_failed': { th: 'ให้ยศจากคำสั่งหรือการตอบกลับอัตโนมัติไม่สำเร็จ', en: 'Rays role was not given' },
}

export function auditEventLabel(eventType: string, locale: Locale) {
  return auditLabels[eventType]?.[locale] ?? eventType
}

export function AuditList({ activity, locale }: { activity: Stats['activity'] | undefined; locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const auditDate = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Bangkok' })
  return (
    <div className="rounded-xl border border-white/10 bg-black/25 p-4 sm:p-5">
      <h3 className="text-base font-semibold">{t('บันทึกกิจกรรมล่าสุด', 'Recent activity')}</h3>
      {activity === undefined ? <p className="muted mt-2 text-sm">{t('ยังไม่มีข้อมูลให้แสดงจากบันทึกกิจกรรม', 'Activity data is unavailable.')}</p> : activity.length === 0 ? <p className="muted mt-2 text-sm">{t('ยังไม่มีบันทึกสำหรับเซิร์ฟเวอร์นี้', 'No activity has been recorded for this server.')}</p> : (
        <ul className="mt-2 divide-y divide-white/10">
          {activity.map(entry => (
            <li key={entry.id} className="flex flex-wrap justify-between gap-x-3 gap-y-1 py-3 text-sm">
              <span className="break-words">{entry.label ?? auditEventLabel(entry.eventType, locale)}</span>
              <time className="muted text-xs" dateTime={entry.createdAt}>{auditDate.format(new Date(entry.createdAt))}</time>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function ClubComparison({ locale }: { locale: Locale }) {
  const t = (th: string, en: string) => localize(locale, th, en)
  const rows = [
    { name: t('เพลงและเพลย์ลิสต์', 'Music and playlists'), standard: t('การเล่นเพลงพื้นฐาน', 'Standard playback'), club: t('เพลย์ลิสต์ขั้นสูงและเสียงคุณภาพสูง', 'Advanced playlists and high-quality audio') },
    { name: t('เทมเพลตจัดเซิร์ฟเวอร์', 'Server templates'), standard: t('ชุดพื้นฐาน', 'Standard templates'), club: t('เพิ่มธีมพิเศษ', 'Extra themes') },
    { name: t('เครดิตและ XP', 'Credits and XP'), standard: t('รางวัลพื้นฐาน', 'Standard rewards'), club: t('เพิ่มโบนัสรายวัน', 'Extra daily bonuses') },
    { name: t('แจ้งเตือนไลฟ์สด', 'Livestream alerts'), standard: t('จํานวนช่องตามแผนพื้นฐาน', 'Standard channel limit'), club: t('เพิ่มจำนวนช่องที่ติดตามได้', 'Follow more channels') },
    { name: t('สถิติกิจกรรม', 'Activity reports'), standard: t('สถิติช่วงล่าสุด', 'Recent activity'), club: t('ดูสถิติย้อนหลังได้นานขึ้น', 'Longer activity history') },
  ]
  return (
    <GuildSection id="club" title="Prism Club" description={t('เปรียบเทียบฟีเจอร์พื้นฐานกับสิทธิประโยชน์สำหรับสมาชิก Club', 'Compare standard features and planned Prism Club benefits.')} icon={Crown}>
      <table className="w-full table-fixed border-collapse text-left text-sm [overflow-wrap:anywhere]">
        <caption className="sr-only">{t('เปรียบเทียบแผนพื้นฐานกับ Prism Club', 'Compare standard features and Prism Club')}</caption>
        <thead>
          <tr className="border-b border-white/15">
            <th className="w-[43%] py-3 pr-2" scope="col">{t('ฟีเจอร์', 'Feature')}</th>
            <th className="w-[25%] py-3 pr-2" scope="col">{t('พื้นฐาน', 'Standard')}</th>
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
      <p className="muted flex items-start gap-2 text-sm"><CircleHelp size={16} aria-hidden="true" className="mt-0.5 shrink-0" /> {t('ตัวอย่างสิทธิประโยชน์ตามแผน การตรวจสิทธิ์สมาชิกผ่าน Discord รอเชื่อมต่อ Worker', 'These benefits are planned. Discord membership verification requires the Prism worker.')}</p>
    </GuildSection>
  )
}
