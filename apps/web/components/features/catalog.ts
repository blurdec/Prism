import {
  AudioLines, Clock3, FolderTree, Headphones, Layers3, ListMusic,
  LockKeyhole, ShieldCheck, Ticket, UserRoundCheck, type LucideIcon,
} from 'lucide-react'
import type { Localized } from '@/lib/i18n'

type Capability = {
  label: Localized
  explanation: Localized
  icon: LucideIcon
}

type Feature = {
  label: Localized
  title: Localized
  description: Localized
  previewDescription: Localized
  icon: LucideIcon
  action: { label: Localized; href: string }
  capabilities: Capability[]
}

export const features = {
  music: {
    label: { th: 'ระบบเพลง', en: 'Music' },
    title: { th: 'ฟังเพลงด้วยกันในห้องเสียง', en: 'Listen together in voice channels' },
    description: { th: 'ให้สมาชิกเพิ่มเพลงลงคิวเดียวกัน แล้วจัดการการเล่นจาก Discord ด้วยบทบาท DJ', en: 'Let members add tracks to a shared queue and use a DJ role to manage playback in Discord.' },
    previewDescription: { th: 'เครื่องเล่นบนเว็บใช้เสียงสังเคราะห์และคิวตัวอย่าง การเล่นผ่านบอทในห้องเสียงจริงยังไม่เปิดใช้', en: 'Music features require a configured voice worker and the appropriate Discord permissions.' },
    icon: AudioLines,
    action: { label: { th: 'ลองเครื่องเล่นเพลง', en: 'View music commands' }, href: '/commands' },
    capabilities: [
      { label: { th: 'คิวเพลงร่วมกัน', en: 'Shared queue' }, explanation: { th: 'ดูเพลงที่กำลังเล่นและเพลงถัดไปจากคิวเดียวกัน', en: 'See what is playing and what is next in a single queue.' }, icon: ListMusic },
      { label: { th: 'ควบคุมการเล่น', en: 'Playback controls' }, explanation: { th: 'เล่น หยุด ข้าม ปรับเสียง หรือสลับเอฟเฟกต์เสียงในเครื่องเล่นตัวอย่าง', en: 'The Voice Worker supports playing, pausing, resuming, and skipping tracks. Server managers can shuffle or clear the pending queue.' }, icon: Headphones },
      { label: { th: 'กำหนดบทบาท DJ', en: 'DJ role' }, explanation: { th: 'ตั้งบทบาทที่ใช้ควบคุมเพลง แล้วตรวจสิทธิ์เชื่อมต่อและพูดของบอทในห้องเสียง', en: 'Set a role for playback controls and check the bot’s Connect and Speak permissions in the voice channel.' }, icon: ShieldCheck },
    ],
  },
  rooms: {
    label: { th: 'จัดห้อง Discord', en: 'Channel setup' },
    title: { th: 'จัดห้องใหม่จากเทมเพลต', en: 'Set up channels from a template' },
    description: { th: 'เลือกโครงสร้างให้เหมาะกับชุมชน แล้วดูว่าห้องไหนใช้ต่อได้ ห้องไหนต้องสร้าง และห้องไหนยังติดสิทธิ์', en: 'Choose a layout for your community and see which channels can be reused, which will be created, and which need permissions.' },
    previewDescription: { th: 'ตัวอย่างทำงานกับผังห้องจำลองในเบราว์เซอร์ การสร้างหรือเปลี่ยนชื่อห้องใน Discord จริงยังไม่เปิดใช้', en: 'Live channel creation and renaming are not available on this website yet.' },
    icon: FolderTree,
    action: { label: { th: 'ลองจัดห้อง', en: 'View channel commands' }, href: '/commands' },
    capabilities: [
      { label: { th: 'เทมเพลตไทยและอังกฤษ', en: 'Thai and English templates' }, explanation: { th: 'ลองสลับระหว่างโครงสร้างชุมชนเกมกับห้องเรียน ตามภาษาที่สมาชิกใช้', en: 'Try gaming and study layouts in the language your members use.' }, icon: FolderTree },
      { label: { th: 'ตรวจผลก่อนสร้าง', en: 'Review before creating channels' }, explanation: { th: 'ดูห้องเดิม ห้องที่จะเพิ่ม และรายการที่ติดสิทธิ์ก่อนจำลองการใช้งาน', en: 'Review existing channels, additions, and permission requirements before applying a layout.' }, icon: Layers3 },
      { label: { th: 'ทำงานต่อจากครั้งก่อน', en: 'Resume a previous run' }, explanation: { th: 'ทดลองหยุดงานและทำต่อโดยคงห้องที่สร้างแล้ว พร้อมดูคิวเปลี่ยนชื่อห้อง', en: 'Pause and resume setup without duplicating channels, then inspect the rename queue.' }, icon: Clock3 },
    ],
  },
  tickets: {
    label: { th: 'ระบบทิกเก็ต', en: 'Support tickets' },
    title: { th: 'รับเรื่องในห้องส่วนตัว', en: 'Handle requests in private channels' },
    description: { th: 'ออกแบบขั้นตอนช่วยเหลือตั้งแต่สมาชิกเปิดทิกเก็ต ทีมงานรับเรื่อง จนถึงปิดงานและเก็บประวัติการสนทนา', en: 'Follow the support workflow from opening a ticket to staff triage, resolution, and saving a transcript.' },
    previewDescription: { th: 'ลองเปิดและดาวน์โหลดประวัติจากทิกเก็ตจำลอง การเปิดห้องช่วยเหลือใน Discord จริงยังไม่เปิดใช้', en: 'Live ticket creation and transcript downloads are not available on this website yet.' },
    icon: Ticket,
    action: { label: { th: 'ลองอ่านประวัติทิกเก็ต', en: 'View ticket commands' }, href: '/commands' },
    capabilities: [
      { label: { th: 'แผงเปิดทิกเก็ต', en: 'Ticket panel' }, explanation: { th: 'ให้สมาชิกเลือกหัวข้อก่อนแยกการสนทนาไปยังห้องช่วยเหลือ', en: 'Let members choose a category before moving the conversation into a support channel.' }, icon: Ticket },
      { label: { th: 'กำหนดทีมรับเรื่อง', en: 'Staff access' }, explanation: { th: 'กำหนดให้ผู้เปิดทิกเก็ตและบทบาททีมงานที่เกี่ยวข้องเข้าถึงห้องได้', en: 'Grant channel access to the ticket author and the relevant staff roles.' }, icon: UserRoundCheck },
      { label: { th: 'ประวัติสำหรับผู้มีสิทธิ์', en: 'Restricted transcripts' }, explanation: { th: 'ดูรูปแบบประวัติ HTML และทดลองดาวน์โหลดผ่านลิงก์ตัวอย่างที่หมดอายุ', en: 'Planned private transcripts use expiring download links and permission checks.' }, icon: LockKeyhole },
    ],
  },
} satisfies Record<string, Feature>

export type FeatureId = keyof typeof features
