import { localize, type Locale } from '@/lib/i18n'

export function PreviewBadge({ locale = 'th' }: { locale?: Locale } = {}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 text-xs font-medium text-amber-100">
      <span className="size-1.5 rounded-full bg-amber-300" aria-hidden />
      {localize(locale, 'โหมดพรีวิว', 'Preview')}
    </span>
  )
}
