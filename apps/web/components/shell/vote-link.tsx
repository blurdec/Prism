import type { ReactNode } from 'react'
import { Star } from 'lucide-react'

export function VoteLink({ children = 'โหวตบน Top.gg', className }: { children?: ReactNode; className?: string }) {
  return (
    <a href="https://top.gg" target="_blank" rel="noopener noreferrer" className={className}>
      <Star size={16} aria-hidden="true" />
      {children}
    </a>
  )
}
