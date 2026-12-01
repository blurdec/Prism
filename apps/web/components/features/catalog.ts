import {
  AudioLines, Clock3, FolderTree, Headphones, Layers3, ListMusic,
  LockKeyhole, ShieldCheck, Ticket, UserRoundCheck, type LucideIcon,
} from 'lucide-react'

type Capability = {
  label: string
  explanation: string
  icon: LucideIcon
}

type Feature = {
  label: string
  title: string
  description: string
  previewDescription: string
  icon: LucideIcon
  action: { label: string; href: string }
  capabilities: Capability[]
}

export const features = {
  music: {
    label: 'ระบบเพลง',
    title: 'ฟังเพลงด้วยกันในห้องเสียง',
    description: 'ให้สมาชิกเพิ่มเพลงลงคิวเดียวกัน แล้วจัดการการเล่นจาก Discord ด้วยบทบาท DJ',
    previewDescription: 'เครื่องเล่นบนเว็บใช้เสียงสังเคราะห์และคิวตัวอย่าง ใช้ /music ใน Discord เพื่อเปิดไฟล์เพลงจากโฮสต์ Prism Gateway',
    icon: AudioLines,
    action: { label: 'ลองเครื่องเล่นเพลง', href: '/demo?tab=music' },
    capabilities: [
      { label: 'คิวเพลงร่วมกัน', explanation: 'ดูเพลงที่กำลังเล่นและเพลงถัดไปจากคิวเดียวกัน', icon: ListMusic },
      { label: 'ควบคุมการเล่น', explanation: 'เล่น หยุด ข้าม ปรับเสียง หรือสลับเอฟเฟกต์เสียงในเครื่องเล่นตัวอย่าง', icon: Headphones },
      { label: 'กำหนดบทบาท DJ', explanation: 'ตั้งบทบาทที่ใช้ควบคุมเพลง แล้วตรวจสิทธิ์เชื่อมต่อและพูดของบอทในห้องเสียง', icon: ShieldCheck },
    ],
  },
  rooms: {
    label: 'จัดห้อง Discord',
    title: 'จัดห้องใหม่จากเทมเพลต',
    description: 'เลือกโครงสร้างให้เหมาะกับชุมชน แล้วดูว่าห้องไหนใช้ต่อได้ ห้องไหนต้องสร้าง และห้องไหนยังติดสิทธิ์',
    previewDescription: 'ลองจัดห้องในเบราว์เซอร์ แล้วใช้ /decorator preview ในเซิร์ฟเวอร์ที่ตั้งค่า Prism Gateway เพื่อสร้างห้องจริง',
    icon: FolderTree,
    action: { label: 'ลองจัดห้อง', href: '/demo?tab=rooms' },
    capabilities: [
      { label: 'เทมเพลตไทยและอังกฤษ', explanation: 'เลือกธีมชุมชนเกม เรียนและพักผ่อน คาเฟ่ หรือสตูดิโอครีเอเตอร์ แล้วเลือกชื่อห้องภาษาไทยหรืออังกฤษ', icon: FolderTree },
      { label: 'ตรวจผลก่อนสร้าง', explanation: 'ดูห้องเดิม ห้องที่จะเพิ่ม และรายการที่จะข้ามก่อนกดยืนยัน', icon: Layers3 },
      { label: 'ทำงานต่อจากครั้งก่อน', explanation: 'ถ้าสร้างไม่ครบ ดูพรีวิวใหม่เพื่อทำต่อจากห้องที่สร้างไว้', icon: Clock3 },
    ],
  },
  tickets: {
    label: 'ระบบทิกเก็ต',
    title: 'รับเรื่องในห้องส่วนตัว',
    description: 'ออกแบบขั้นตอนช่วยเหลือตั้งแต่สมาชิกเปิดทิกเก็ต ทีมงานรับเรื่อง จนถึงปิดงานและเก็บประวัติการสนทนา',
    previewDescription: 'ลองดูประวัติจำลองบนเว็บ หรือตั้งค่า /ticket setup และ /ticket panel เพื่อใช้ห้องช่วยเหลือจริงบน Prism Gateway',
    icon: Ticket,
    action: { label: 'ลองอ่านประวัติทิกเก็ต', href: '#ticket-transcript' },
    capabilities: [
      { label: 'แผงเปิดทิกเก็ต', explanation: 'ให้สมาชิกเลือกหัวข้อก่อนแยกการสนทนาไปยังห้องช่วยเหลือ', icon: Ticket },
      { label: 'กำหนดทีมรับเรื่อง', explanation: 'กำหนดให้ผู้เปิดทิกเก็ตและบทบาททีมงานที่เกี่ยวข้องเข้าถึงห้องได้', icon: UserRoundCheck },
      { label: 'ประวัติสำหรับผู้มีสิทธิ์', explanation: 'ดูรูปแบบประวัติ HTML และทดลองดาวน์โหลดผ่านลิงก์ตัวอย่างที่หมดอายุ', icon: LockKeyhole },
    ],
  },
} satisfies Record<string, Feature>

export type FeatureId = keyof typeof features
