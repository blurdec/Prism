'use client'

import { LoaderCircle } from 'lucide-react'
import { useLocale } from '@/components/i18n/locale-provider'
import type { Localized } from '@/lib/i18n'

const labels = {
  dashboard: { th: 'กำลังโหลดแดชบอร์ด', en: 'Loading dashboard' },
  leaderboard: { th: 'กำลังโหลดกระดานอันดับ', en: 'Loading leaderboard' },
} satisfies Record<string, Localized>

export function LoadingPanel({ area }: { area: keyof typeof labels }) {
  const locale = useLocale()

  return (
    <main className="page"><div className="wrap">
      <div className="panel fui-notice" role="status">
        <div className="hd"><h3><LoaderCircle size={16} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />{labels[area][locale]}</h3><span className="chip cy"><i />LOADING</span></div>
      </div>
    </div></main>
  )
}
