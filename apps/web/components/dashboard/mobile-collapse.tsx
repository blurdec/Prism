'use client'

import { ChevronDown } from 'lucide-react'
import { useId, useState, type ReactNode } from 'react'

/**
 * On phones (below the `sm` breakpoint) shows a one-line summary and hides the details until opened.
 * From `sm` up the details are always shown and the toggle is hidden, so the desktop layout is unchanged.
 */
export function MobileCollapse({ summary, children, label = 'details' }: { summary: ReactNode; children: ReactNode; label?: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <>
      <div className="flex items-center justify-between gap-3 sm:hidden">
        <div className="min-w-0 text-sm">{summary}</div>
        <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(value => !value)}
          className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2 text-sm font-medium text-indigo-200 hover:text-white">
          {open ? 'Hide' : 'Show'}<span className="sr-only"> {label}</span>
          <ChevronDown size={16} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
      <div id={id} className={`space-y-4 ${open ? '' : 'max-sm:hidden'}`}>{children}</div>
    </>
  )
}
