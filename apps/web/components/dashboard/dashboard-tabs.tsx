'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'

export type DashboardTab = { id: string; label: string; href: string }

/**
 * The tab row under a dashboard page title. On narrow screens the row scrolls sideways: the active tab is scrolled
 * into view, and a fade on each side shows that more tabs are hidden there.
 */
export function DashboardTabs({ tabs, active, label }: { tabs: DashboardTab[]; active: string; label: string }) {
  const row = useRef<HTMLElement>(null)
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

  return (
    <div className="fui-tabs">
      <nav ref={row} className="tabs" aria-label={label}>
        {tabs.map(tab => (
          <Link key={tab.id} href={tab.href} prefetch={false} aria-current={active === tab.id ? 'page' : undefined} className={active === tab.id ? 'on' : undefined}>
            {tab.label}
          </Link>
        ))}
      </nav>
      <span aria-hidden className="fui-fade l" data-on={more.left} />
      <span aria-hidden className="fui-fade r" data-on={more.right} />
    </div>
  )
}
