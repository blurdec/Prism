'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

export type DashboardTab = { id: string; label: string; href: string }

/**
 * The tab row under a dashboard page title. On narrow screens the row scrolls sideways: the active tab is scrolled
 * into view, and a fade on each side shows that more tabs are hidden there.
 */
export function DashboardTabs({ tabs, active, label }: { tabs: DashboardTab[]; active: string; label: string }) {
  const row = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState({ left: false, right: false })

  useEffect(() => {
    const element = row.current
    if (!element) return
    const update = () => setMore({
      left: element.scrollLeft > 4,
      right: element.scrollLeft + element.clientWidth < element.scrollWidth - 4,
    })
    const current = element.querySelector<HTMLElement>('[aria-current="page"]')
    if (current) {
      const offset = current.offsetLeft - (element.clientWidth - current.offsetWidth) / 2
      element.scrollLeft = Math.max(0, offset)
    }
    update()
    element.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(element)
    return () => { element.removeEventListener('scroll', update); observer.disconnect() }
  }, [active])

  const fade = 'pointer-events-none absolute inset-y-0 w-8 transition-opacity from-[var(--bg)] to-transparent'
  return (
    <nav className="relative mb-6" aria-label={label}>
      <div ref={row} className="flex gap-1 overflow-x-auto shadow-[inset_0_-1px_0_rgb(255_255_255/0.1)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(tab => (
          <Link key={tab.id} href={tab.href} prefetch={false} aria-current={active === tab.id ? 'page' : undefined}
            className={'shrink-0 whitespace-nowrap border-b-2 px-3 pb-2.5 pt-2 text-sm transition-colors ' + (active === tab.id
              ? 'border-cyan-200 font-semibold text-white [border-image:linear-gradient(90deg,#7ff3ff,#ff7bd8)_1]' : 'border-transparent text-slate-400 hover:text-slate-200')}>
            {tab.label}
          </Link>
        ))}
      </div>
      <span aria-hidden className={`${fade} left-0 bg-gradient-to-r ${more.left ? 'opacity-100' : 'opacity-0'}`} />
      <span aria-hidden className={`${fade} right-0 bg-gradient-to-l ${more.right ? 'opacity-100' : 'opacity-0'}`} />
    </nav>
  )
}
