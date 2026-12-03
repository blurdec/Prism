'use client'

import { Menu, X } from 'lucide-react'
import { useEffect, useId, useRef, type MouseEvent, type ReactNode } from 'react'
import styles from './dashboard.module.css'

export function MobileDashboardMenu({ header, children, account }: {
  header: ReactNode
  children: ReactNode
  account?: ReactNode
}) {
  const drawer = useRef<HTMLDialogElement>(null)
  const drawerId = useId()
  const titleId = useId()

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)')
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [])

  function closeOnLink(event: MouseEvent) {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    if (event.target instanceof Element && event.target.closest('a[href]')) drawer.current?.close()
  }

  return (
    <>
      <button type="button" className={styles.mobileMenuButton} aria-label="Open dashboard menu"
        aria-haspopup="dialog" aria-controls={drawerId} onClick={() => drawer.current?.showModal()}>
        <Menu size={21} aria-hidden />
      </button>
      <dialog id={drawerId} ref={drawer} className={styles.mobileDrawer} aria-labelledby={titleId}
        onClick={event => { if (event.target === event.currentTarget) drawer.current?.close() }}>
        <div className={styles.drawerInner}>
          <header className={styles.drawerHeader}>
            <h2 id={titleId} className="sr-only">Dashboard menu</h2>
            {header}
            <button type="button" className={styles.mobileMenuButton} aria-label="Close dashboard menu"
              onClick={() => drawer.current?.close()} autoFocus>
              <X size={20} aria-hidden />
            </button>
          </header>
          <nav className={styles.drawerNavigation} aria-label="Dashboard sections" onClick={closeOnLink}>
            {children}
          </nav>
          {account && <div className={styles.drawerAccount}>{account}</div>}
        </div>
      </dialog>
    </>
  )
}
