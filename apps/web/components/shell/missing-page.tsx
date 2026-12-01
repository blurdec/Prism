import Link from 'next/link'
import { ArrowLeft, MapPinOff, Terminal } from 'lucide-react'
import { localize, localizePath, type Locale } from '@/lib/i18n'

export function MissingPage({ locale }: { locale: Locale }) {
  return <main className="page-shell py-16 sm:py-24">
    <section className="panel relative isolate mx-auto max-w-2xl space-y-5 overflow-hidden text-center sm:py-14!">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_top,rgba(99,102,241,0.2),transparent_64%)]" />
      <span className="feature-icon mx-auto"><MapPinOff size={21} aria-hidden="true" /></span>
      <p className="eyebrow text-cyan-200!">404</p>
      <h1 className="text-3xl font-bold sm:text-5xl">{localize(locale, 'ไม่พบหน้าที่คุณกำลังหา', 'Page not found')}</h1>
      <p className="muted">{localize(locale, 'ตรวจสอบที่อยู่ หรือกลับไปหน้าแรกเพื่อไปยังส่วนอื่นของ Prism', 'Check the address or return to the Prism homepage.')}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href={localizePath('/', locale)} className="button button-primary"><ArrowLeft size={17} aria-hidden="true" />{localize(locale, 'กลับหน้าแรก', 'Return home')}</Link>
        <Link href={localizePath('/commands', locale)} className="button"><Terminal size={17} aria-hidden="true" />{localize(locale, 'ดูคู่มือคำสั่ง', 'Command guide')}</Link>
      </div>
    </section>
  </main>
}
