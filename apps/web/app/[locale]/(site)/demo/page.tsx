import { FlaskConical } from 'lucide-react'
import { DemoTabs } from '@/components/demo/tabs'
import { PreviewBadge } from '@/components/home/preview-badge'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type DemoPageProps = {
  params: Promise<{ locale: string }>
  searchParams: Promise<{ tab?: string | string[] }>
}

export async function generateMetadata({ params }: DemoPageProps) {
  const locale = await getLocale(params)
  return pageMetadata({
    locale,
    title: localize(locale, 'ทดลองเล่น', 'Interactive demo'),
    description: localize(locale, 'ลองเครื่องเล่นเพลง มินิเกม สุ่มการ์ด และจัดห้อง Discord ในเดโมของ Prism', 'Try Prism’s music player, mini games, card packs, and Discord channel setup in your browser.'),
    path: '/demo',
  })
}

export default async function DemoPage({ params, searchParams }: DemoPageProps) {
  const locale = await getLocale(params)
  const { tab } = await searchParams
  const initialTab = tab === 'economy' || tab === 'rooms' ? tab : 'music'

  return (
    <main className="page-shell py-10 sm:py-14">
      <header className="max-w-3xl">
        <p className="eyebrow mb-3"><FlaskConical size={15} aria-hidden /> {localize(locale, "เดโมแบบโต้ตอบ", "Interactive demo")}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">{localize(locale, "ทดลองเล่น Prism", "Try Prism")}</h1>
          <PreviewBadge locale={locale} />
        </div>
        <p className="muted mt-4 text-sm leading-relaxed sm:text-base">
          {localize(locale, "ลองควบคุมเพลง เล่นมินิเกม สุ่มการ์ด และจัดห้อง Discord ด้วยข้อมูลจำลองในเบราว์เซอร์ เปิดเล่นได้ทันทีโดยไม่ต้องล็อกอิน", "Try playback controls, play mini games, open card packs, and set up sample Discord channels in your browser. No sign-in required.")}
        </p>
      </header>
      <DemoTabs key={initialTab} initialTab={initialTab} />
    </main>
  )
}
