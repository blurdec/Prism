import { Activity } from 'lucide-react'
import { pageMetadata } from '@/lib/site-metadata'
import { StatusBoard } from './status-board'

export const metadata = pageMetadata({
  title: 'สถานะระบบ',
  description: 'ตรวจการตอบสนองและเวลาแฝงของเว็บ Prism, Discord HTTP Interactions, Supabase DB, Supabase Auth และ Lavalink',
  path: '/status',
})

export default function StatusPage() {
  return (
    <main className="page-shell py-10 sm:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow mb-3"><Activity size={15} aria-hidden /> Prism Status</p>
        <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">สถานะระบบ</h1>
        <p className="muted mt-4 max-w-2xl text-sm leading-relaxed sm:text-base">ดูผลตรวจการตอบสนองล่าสุดของบริการ Prism และระยะเวลาที่เซิร์ฟเวอร์ใช้ทดสอบการเชื่อมต่อ</p>
      </header>
      <StatusBoard />
    </main>
  )
}
