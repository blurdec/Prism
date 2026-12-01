import Link from 'next/link'
import { KeyRound } from 'lucide-react'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({ title: 'เชื่อมต่อ Discord', description: 'สถานะลิงก์เชิญ Prism เข้า Discord', path: '/invite/setup', index: false })

export default function InviteSetupPage() {
  return (
    <main className="page-shell py-12 sm:py-20">
      <section className="panel max-w-2xl px-6 py-8 sm:px-9">
        <p className="eyebrow mb-3"><KeyRound size={15} aria-hidden /> ตั้งค่า Discord</p>
        <h1 className="text-3xl font-semibold sm:text-4xl">ยังเปิดลิงก์เชิญ Prism ไม่ได้</h1>
        <p className="muted mt-4 leading-relaxed">เวอร์ชันนี้ยังไม่มี Discord Application ID คุณสามารถดูแดชบอร์ดพรีวิวและลองใช้งานฟีเจอร์ตัวอย่างได้</p>
        <div className="mt-5 rounded-xl border border-indigo-300/20 bg-indigo-400/8 p-4 text-sm">
          <h2 className="text-base font-semibold">สำหรับผู้ดูแล Prism</h2>
          <p className="muted mt-2 leading-relaxed">
            คัดลอก Application ID จาก Discord Developer Portal ในหน้า General Information
            แล้วเพิ่ม <code className="break-all font-mono text-cyan-200">DISCORD_APPLICATION_ID</code> ใน Environment Variables ของโปรเจกต์ Vercel และ deploy ใหม่
          </p>
        </div>
        <div className="mt-7 flex flex-wrap gap-3">
          <Link className="button button-primary min-h-11" href="/dashboard">เปิดแดชบอร์ด</Link>
          <Link className="button min-h-11" href="/">กลับหน้าหลัก</Link>
        </div>
      </section>
    </main>
  )
}
