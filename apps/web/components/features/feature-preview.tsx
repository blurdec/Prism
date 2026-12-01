import {
  AudioLines, Check, CircleCheck, Clock3, FileText, Folder, Hash, LockKeyhole,
  Plus, Radio, Ticket, UserRoundCheck, Volume2,
} from 'lucide-react'
import { formatTime, tracks } from '@/components/demo/tracks'
import { localize, type Locale } from '@/lib/i18n'
import styles from './feature-detail.module.css'

const waveform = [12, 20, 34, 20, 16, 44, 64, 42, 30, 39, 56, 68, 45, 33, 58, 76, 84, 57, 43, 61, 72, 46, 32, 51, 62, 40, 28, 41, 30, 20, 31, 18]

export function MusicPreview({ locale }: { locale: Locale }) {
  const [current, ...queue] = tracks

  return (
    <figure className={styles.preview}>
      <figcaption><Radio size={16} aria-hidden="true" /> {localize(locale, "ตัวอย่างเครื่องเล่น", "Player preview")}</figcaption>
      <div className={styles.track}>
        <span className={styles.album}><AudioLines size={29} aria-hidden="true" /></span>
        <div><strong>{current.name}</strong><span>{current.artist}</span></div>
        <span className={styles.monoValue}>{formatTime(current.seconds)}</span>
      </div>
      <div className={styles.waveform} aria-hidden="true">
        {waveform.map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}
      </div>
      <p className={styles.listLabel}>{localize(locale, "เพลงถัดไปในคิว", "Up next")}</p>
      <ol className={styles.sampleList}>
        {queue.slice(0, 2).map((track) => (
          <li key={track.id}><span>{track.name}</span><span className={styles.monoValue}>{formatTime(track.seconds)}</span></li>
        ))}
      </ol>
    </figure>
  )
}

const roomRows = [
  { label: { th: 'พูดคุย', en: 'general' }, icon: Hash, state: { th: 'ใช้ห้องเดิม', en: 'Reuse channel' }, stateIcon: Check, tone: 'success' },
  { label: { th: 'หาปาร์ตี้', en: 'looking-for-party' }, icon: Hash, state: { th: 'สร้างเพิ่ม', en: 'Create' }, stateIcon: Plus, tone: 'create' },
  { label: { th: 'ห้องเสียง', en: 'voice-lobby' }, icon: Volume2, state: { th: 'สร้างเพิ่ม', en: 'Create' }, stateIcon: Plus, tone: 'create' },
  { label: { th: 'ทีมดูแล', en: 'staff' }, icon: Hash, state: { th: 'สิทธิ์ไม่พอ', en: 'Missing permission' }, stateIcon: LockKeyhole, tone: 'blocked' },
]

export function RoomsPreview({ locale }: { locale: Locale }) {
  return (
    <figure className={styles.preview}>
      <figcaption><Folder size={16} aria-hidden="true" /> {localize(locale, "ตัวอย่างผลเปรียบเทียบ", "Channel changes preview")}</figcaption>
      <div className={styles.sampleHeading}>
        <span>{localize(locale, "เทมเพลต", "Template")}</span>
        <strong>{localize(locale, "ชุมชนเกม", "Gaming Community")}</strong>
      </div>
      <ul className={styles.sampleList}>
        {roomRows.map(({ label, icon: Icon, state, stateIcon: StateIcon, tone }) => (
          <li key={label.en}>
            <span><Icon size={16} aria-hidden="true" /><span lang={locale}>{label[locale]}</span></span>
            <span className={styles.sampleState} data-tone={tone}><StateIcon size={14} aria-hidden="true" />{state[locale]}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

const ticketSteps = [
  { title: { th: 'สมาชิกเปิดทิกเก็ต', en: 'Member opens a ticket' }, detail: { th: 'แจ้งปัญหาการเข้าถึงห้องสมาชิก', en: 'Reports a problem accessing a members-only channel' }, time: '18:20', icon: Ticket },
  { title: { th: 'ทีมงานรับเรื่อง', en: 'Staff picks up the ticket' }, detail: { th: 'ตรวจสอบสิทธิ์การเข้าถึงห้อง', en: 'Checks the channel permissions' }, time: '18:23', icon: UserRoundCheck },
  { title: { th: 'แก้ไขแล้วและปิดทิกเก็ต', en: 'Issue resolved and ticket closed' }, detail: { th: 'บันทึกประวัติการสนทนา', en: 'Saves a conversation transcript' }, time: '18:30', icon: CircleCheck },
]

export function TicketsPreview({ locale }: { locale: Locale }) {
  return (
    <figure className={styles.preview}>
      <figcaption><FileText size={16} aria-hidden="true" /> {localize(locale, "ตัวอย่างทิกเก็ต", "Sample ticket")} <span className={styles.monoValue}>#N-024</span></figcaption>
      <ol className={styles.timeline}>
        {ticketSteps.map(({ title, detail, time, icon: Icon }) => (
          <li key={time}>
            <span className={styles.timelineIcon}><Icon size={17} aria-hidden="true" /></span>
            <div><strong>{title[locale]}</strong><span>{detail[locale]}</span></div>
            <time className={styles.monoValue} dateTime={time}><Clock3 size={12} aria-hidden="true" />{time}</time>
          </li>
        ))}
      </ol>
    </figure>
  )
}
