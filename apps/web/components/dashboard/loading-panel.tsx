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
    <main className="page-shell py-10">
      <div className="panel flex min-h-36 items-center gap-3 text-indigo-100" role="status">
        <LoaderCircle size={19} className="shrink-0 animate-spin motion-reduce:animate-none" aria-hidden="true" />
        <p className="text-lg font-semibold">{labels[area][locale]}</p>
      </div>
    </main>
  )
}
