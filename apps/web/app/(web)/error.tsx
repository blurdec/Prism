'use client'

import { RotateCcw } from 'lucide-react'
import Link from '@/components/i18n/link'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'

export default function PageError({ reset }: { reset: () => void }) {
  const locale = useLocale()

  return <main className="site-v2 page-shell py-12">
    <section className="panel mx-auto max-w-xl space-y-4" aria-labelledby="route-error">
      <h1 id="route-error" className="text-2xl font-semibold tracking-[-.02em]">{localize(locale, 'เปิดหน้านี้ไม่สำเร็จ', 'This page could not load')}</h1>
      <p className="muted">{localize(locale, 'ลองอีกครั้ง หรือกลับไปยังหน้าแรกของ Prism', 'Try again or return to the Prism homepage.')}</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" className="button button-primary" onClick={reset}>
          <RotateCcw size={16} aria-hidden="true" />{localize(locale, 'ลองอีกครั้ง', 'Try again')}
        </button>
        <Link className="button" href="/">{localize(locale, 'หน้าแรก', 'Home')}</Link>
      </div>
    </section>
  </main>
}
