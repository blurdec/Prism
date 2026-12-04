import Link from 'next/link'
import { ArrowLeft, Terminal } from 'lucide-react'
import { localize, localizePath, type Locale } from '@/lib/i18n'

export function MissingPage({ locale }: { locale: Locale }) {
  return <main className="site-v2 page-shell py-16 sm:py-24">
    <section className="mx-auto max-w-xl space-y-4">
      <p className="eyebrow">404</p>
      <h1 className="text-3xl font-semibold tracking-[-.03em] sm:text-4xl">{localize(locale, 'ไม่พบหน้าที่คุณกำลังหา', 'Page not found')}</h1>
      <p className="muted">{localize(locale, 'ตรวจสอบที่อยู่ หรือกลับไปหน้าแรกเพื่อไปยังส่วนอื่นของ Prism', 'Check the address or return to the Prism homepage.')}</p>
      <div className="flex flex-wrap gap-3 pt-2">
        <Link href={localizePath('/', locale)} className="button button-primary"><ArrowLeft size={17} aria-hidden="true" />{localize(locale, 'กลับหน้าแรก', 'Return home')}</Link>
        <Link href={localizePath('/commands', locale)} className="button"><Terminal size={17} aria-hidden="true" />{localize(locale, 'ดูคู่มือคำสั่ง', 'Command guide')}</Link>
      </div>
    </section>
  </main>
}
