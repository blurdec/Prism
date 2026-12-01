import type { ReactNode } from 'react'
import { Star } from 'lucide-react'
import { localize, type Locale } from '@/lib/i18n'

export function VoteLink({ href, locale = 'th', children, className }: {
  href: string | null
  locale?: Locale
  children?: ReactNode
  className?: string
}) {
  if (!href) return null

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      <Star size={16} aria-hidden="true" />
      {children ?? localize(locale, 'โหวตบน Top.gg', 'Vote on Top.gg')}
    </a>
  )
}
