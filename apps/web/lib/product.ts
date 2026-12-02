import type { Localized } from './i18n'
export const copy = (th: string, en: string): Localized => ({ th, en })
export const availabilityLabels = {
  available: copy('พร้อมใช้งาน', 'Available'),
  beta: copy('เบต้า', 'Beta'),
  'coming-soon': copy('เร็ว ๆ นี้', 'Coming Soon'),
} as const
export type Availability = keyof typeof availabilityLabels

export const features = [
  { id: 'dashboard', href: '/dashboard', status: 'beta', title: copy('แดชบอร์ดเซิร์ฟเวอร์', 'Server dashboard'), description: copy('ข้อมูลจริงต้องเชื่อม Discord และฐานข้อมูล', 'Live settings and activity require Discord sign-in and a configured database.') },
  { id: 'music', href: '/features/music', status: 'beta', title: copy('เพลงในห้องเสียง', 'Voice music'), description: copy('เปิดคลังเพลงบน Voice Worker ที่ตั้งค่าไว้', 'Play a local audio catalog on a configured Voice Worker.') },
  { id: 'alerts', href: '/docs#twitch', status: 'beta', title: copy('แจ้งเตือนไลฟ์ Twitch', 'Twitch alerts'), description: copy('ปรับข้อความ Embed ได้ รองรับหนึ่งช่อง Twitch ต่อเซิร์ฟเวอร์', 'Customize an embed for one Twitch channel per configured server.') },
  { id: 'cards', href: '/cards', status: 'available', title: copy('สารานุกรมการ์ด', 'Card Codex'), description: copy('สำรวจการ์ดและอัตราสุ่ม พร้อมลองเปิดแพ็กบนเว็บ', 'Explore the card catalog and drop rates, and try a pack on the web.') },
  { id: 'rooms', href: '/features/rooms', status: 'coming-soon', title: copy('จัดห้อง Discord', 'Room setup'), description: copy('ลองธีมบนเว็บได้ ระบบสร้างห้องเสียงส่วนตัวยังอยู่ในแผน', 'Try layout themes in the browser. Private voice rooms are in development.') },
  { id: 'tickets', href: '/features/tickets', status: 'coming-soon', title: copy('ทิกเก็ตช่วยเหลือ', 'Support tickets'), description: copy('ดูประวัติตัวอย่าง ระบบเปิดทิกเก็ตใน Discord ยังอยู่ในแผน', 'Explore sample transcripts. Live Discord tickets are in development.') },
] as const satisfies readonly { id: string; href: string; status: Availability; title: Localized; description: Localized }[]

export const questions = [
  [copy('Prism คืออะไร?', 'What is Prism?'), copy('เครื่องมือสำหรับดูแลชุมชน Discord มีแดชบอร์ด แจ้งเตือน Twitch และเดโมเพลง จัดห้อง และทิกเก็ต', 'A Discord community toolkit with a dashboard, Twitch alerts, and previews for music, rooms, and support.')],
  [copy('ต้องให้สิทธิ์ Administrator ไหม?', 'Does Prism need Administrator?'), copy('Prism ขอสิทธิ์ตามฟีเจอร์ ตรวจรายการสิทธิ์บนหน้า Discord ก่อนอนุญาตได้', 'Prism requests specific permissions. You can review them in Discord before authorizing.')],
  [copy('ลองก่อนติดตั้งได้ไหม?', 'Can I try it before installing?'), copy('ลองแดชบอร์ด เพลงจำลอง และรูปแบบจัดห้องจากตัวอย่างบนหน้านี้ได้เลย', 'Try the dashboard, demo player, and room templates in the preview below.')],
] as const
