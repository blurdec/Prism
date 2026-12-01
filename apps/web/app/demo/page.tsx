import { FlaskConical } from 'lucide-react'
import { DemoTabs } from '@/components/demo/tabs'
import { PreviewBadge } from '@/components/home/preview-badge'
import { pageMetadata } from '@/lib/site-metadata'

export const metadata = pageMetadata({
  title: 'ทดลองเล่น',
  description: 'ลองเครื่องเล่นเพลง มินิเกม สุ่มการ์ด และจัดห้อง Discord ในเดโมของ Prism',
  path: '/demo',
})

export default async function DemoPage({ searchParams }: { searchParams: Promise<{ tab?: string | string[] }> }) {
  const { tab } = await searchParams
  const initialTab = tab === 'economy' || tab === 'rooms' ? tab : 'music'

  return (
    <main className="page-shell py-10 sm:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow mb-3"><FlaskConical size={15} aria-hidden /> เดโมแบบโต้ตอบ</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">ทดลองเล่น Prism</h1>
          <PreviewBadge />
        </div>
        <p className="muted mt-4 text-sm leading-relaxed sm:text-base">
          ลองควบคุมเพลง เล่นมินิเกม สุ่มการ์ด และจัดห้อง Discord ด้วยข้อมูลจำลองในเบราว์เซอร์ เปิดเล่นได้ทันทีโดยไม่ต้องล็อกอิน
        </p>
      </header>
      <DemoTabs key={initialTab} initialTab={initialTab} />
    </main>
  )
}
