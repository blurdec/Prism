import {
  AudioLines, Check, CircleCheck, Clock3, FileText, Folder, Hash, LockKeyhole,
  Plus, Radio, Ticket, UserRoundCheck, Volume2,
} from 'lucide-react'
import { formatTime, tracks } from '@/components/demo/tracks'
import styles from './feature-detail.module.css'

const waveform = [12, 20, 34, 20, 16, 44, 64, 42, 30, 39, 56, 68, 45, 33, 58, 76, 84, 57, 43, 61, 72, 46, 32, 51, 62, 40, 28, 41, 30, 20, 31, 18]

export function MusicPreview() {
  const [current, ...queue] = tracks

  return (
    <figure className={styles.preview}>
      <figcaption><Radio size={16} aria-hidden="true" /> ตัวอย่างเครื่องเล่น</figcaption>
      <div className={styles.track}>
        <span className={styles.album}><AudioLines size={29} aria-hidden="true" /></span>
        <div><strong>{current.name}</strong><span>{current.artist}</span></div>
        <span className={styles.monoValue}>{formatTime(current.seconds)}</span>
      </div>
      <div className={styles.waveform} aria-hidden="true">
        {waveform.map((height, index) => <span key={index} style={{ height: `${height}%` }} />)}
      </div>
      <p className={styles.listLabel}>เพลงถัดไปในคิว</p>
      <ol className={styles.sampleList}>
        {queue.slice(0, 2).map((track) => (
          <li key={track.id}><span>{track.name}</span><span className={styles.monoValue}>{formatTime(track.seconds)}</span></li>
        ))}
      </ol>
    </figure>
  )
}

const roomRows = [
  { label: 'พูดคุย', icon: Hash, state: 'ใช้ห้องเดิม', stateIcon: Check, tone: 'success' },
  { label: 'หาปาร์ตี้', icon: Hash, state: 'สร้างเพิ่ม', stateIcon: Plus, tone: 'create' },
  { label: 'ห้องเสียง', icon: Volume2, state: 'สร้างเพิ่ม', stateIcon: Plus, tone: 'create' },
  { label: 'ทีมดูแล', icon: Hash, state: 'สิทธิ์ไม่พอ', stateIcon: LockKeyhole, tone: 'blocked' },
]

export function RoomsPreview() {
  return (
    <figure className={styles.preview}>
      <figcaption><Folder size={16} aria-hidden="true" /> ตัวอย่างผลเปรียบเทียบ</figcaption>
      <div className={styles.sampleHeading}>
        <span>เทมเพลต</span>
        <strong>ชุมชนเกม</strong>
      </div>
      <ul className={styles.sampleList}>
        {roomRows.map(({ label, icon: Icon, state, stateIcon: StateIcon, tone }) => (
          <li key={label}>
            <span><Icon size={16} aria-hidden="true" />{label}</span>
            <span className={styles.sampleState} data-tone={tone}><StateIcon size={14} aria-hidden="true" />{state}</span>
          </li>
        ))}
      </ul>
    </figure>
  )
}

const ticketSteps = [
  { title: 'สมาชิกเปิดทิกเก็ต', detail: 'แจ้งปัญหาการเข้าถึงห้องสมาชิก', time: '18:20', icon: Ticket },
  { title: 'ทีมงานรับเรื่อง', detail: 'ตรวจสอบสิทธิ์การเข้าถึงห้อง', time: '18:23', icon: UserRoundCheck },
  { title: 'แก้ไขแล้วและปิดทิกเก็ต', detail: 'บันทึกประวัติการสนทนา', time: '18:30', icon: CircleCheck },
]

export function TicketsPreview() {
  return (
    <figure className={styles.preview}>
      <figcaption><FileText size={16} aria-hidden="true" /> ตัวอย่างทิกเก็ต <span className={styles.monoValue}>#N-024</span></figcaption>
      <ol className={styles.timeline}>
        {ticketSteps.map(({ title, detail, time, icon: Icon }) => (
          <li key={title}>
            <span className={styles.timelineIcon}><Icon size={17} aria-hidden="true" /></span>
            <div><strong>{title}</strong><span>{detail}</span></div>
            <time className={styles.monoValue} dateTime={time}><Clock3 size={12} aria-hidden="true" />{time}</time>
          </li>
        ))}
      </ol>
    </figure>
  )
}
