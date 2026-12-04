import type { Localized } from './i18n'
export const copy = (th: string, en: string): Localized => ({ th, en })
export const availabilityLabels = {
  available: copy('พร้อมใช้งาน', 'Available'),
  beta: copy('เบต้า', 'Beta'),
  'coming-soon': copy('เร็ว ๆ นี้', 'Coming Soon'),
} as const
export type Availability = keyof typeof availabilityLabels

export const features = [
  { id: 'dashboard', href: '/dashboard', status: 'beta', title: copy('แดชบอร์ดเซิร์ฟเวอร์', 'Server dashboard'), description: copy('ข้อมูลจริงต้องเชื่อม Discord และฐานข้อมูล', 'Live settings and activity require Discord sign-in and a configured database.'), summary: copy('ตั้งค่า Prism และติดตามกิจกรรมของเซิร์ฟเวอร์ผ่านเว็บ', 'Configure Prism and follow server activity from the browser.') },
  { id: 'music', href: '/features/music', status: 'beta', title: copy('เพลงในห้องเสียง', 'Voice music'), description: copy('เปิดคลังเพลงบน Voice Worker ที่ตั้งค่าไว้', 'Play music through a configured Voice Worker and Lavalink.'), summary: copy('เปิดเพลงในห้องเสียงจาก SoundCloud หรือคลังเพลงที่เตรียมไว้', 'Play music in voice channels from SoundCloud or a curated library.') },
  { id: 'alerts', href: '/docs#twitch', status: 'beta', title: copy('แจ้งเตือนไลฟ์', 'Live alerts'), description: copy('ปรับข้อความ Embed แยกตามแพลตฟอร์มที่เชื่อมต่อ', 'Customize Discord alerts for configured Twitch, YouTube, and TikTok integrations.'), summary: copy('แจ้งในห้อง Discord เมื่อเริ่มไลฟ์บน Twitch, YouTube หรือ TikTok', 'Post to Discord when you go live on Twitch, YouTube, or TikTok.') },
  { id: 'cards', href: '/cards', status: 'available', title: copy('สารานุกรมการ์ด', 'Card Codex'), description: copy('สำรวจการ์ดและอัตราสุ่ม พร้อมลองเปิดแพ็กบนเว็บ', 'Browse the card catalog and compare pack drop rates.') },
  { id: 'rooms', href: '/features/rooms', status: 'coming-soon', title: copy('จัดห้อง Discord', 'Room setup'), description: copy('ลองธีมบนเว็บได้ ระบบสร้างห้องเสียงส่วนตัวยังอยู่ในแผน', 'Try layout themes in the browser. Private voice rooms are in development.') },
  { id: 'tickets', href: '/features/tickets', status: 'coming-soon', title: copy('ทิกเก็ตช่วยเหลือ', 'Support tickets'), description: copy('ห้องช่วยเหลือส่วนตัวพร้อมประวัติการคุย ระบบเปิดทิกเก็ตใน Discord ยังอยู่ในแผน', 'Private support channels with transcripts. Live Discord tickets are in development.') },
] as const satisfies readonly { id: string; href: string; status: Availability; title: Localized; description: Localized; summary?: Localized }[]
