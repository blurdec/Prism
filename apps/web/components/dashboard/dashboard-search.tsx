'use client'

import { Search, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import Link from '@/components/i18n/link'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { dashboardFeatureGroups } from './feature-library-data'

type Result = { label: string; view: string; keywords?: string }

export function DashboardSearch({ serverPath, sections }: { serverPath: string; sections: Result[] }) {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const dialog = useRef<HTMLDialogElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [query, setQuery] = useState('')
  const term = query.trim().toLowerCase()
  const modules = dashboardFeatureGroups.flatMap(group => group.features)
  const matches = sections.filter(section => {
    const labels = modules.filter(item => item.view === section.view).map(item => item.title).join(' ')
    return `${section.label} ${section.keywords ?? ''} ${labels}`.toLowerCase().includes(term)
  })

  function open() {
    if (!dialog.current || dialog.current.open) return
    dialog.current.showModal()
    input.current?.focus()
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
      if (document.querySelector('dialog[open]')) return
      event.preventDefault()
      open()
    }
    document.addEventListener('keydown', shortcut)
    return () => document.removeEventListener('keydown', shortcut)
  }, [])

  return (
    <>
      <button ref={trigger} type="button" className="sdb" onClick={open} aria-keyshortcuts="Control+K Meta+K" aria-haspopup="dialog">
        <svg aria-hidden="true"><use href="#i-search" /></svg>{t('ค้นหาการตั้งค่า', 'Search settings')}<kbd className="m fui-kbd">⌘K</kbd>
      </button>
      <dialog ref={dialog} className="command-dialog" aria-label={t('ค้นหาในแดชบอร์ด', 'Search dashboard')}
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close() }}
        onClose={() => { setQuery(''); trigger.current?.focus() }}>
        <div className="command-search">
          <Search size={18} aria-hidden />
          <input ref={input} aria-label={t('หาส่วนของแดชบอร์ด', 'Find a dashboard section')} placeholder={t('หาส่วนของแดชบอร์ด เช่น เพลง ทิกเก็ต', 'Find a dashboard section')} type="search"
            value={query} onChange={event => setQuery(event.target.value)} />
          <button type="button" aria-label={t('ปิดการค้นหา', 'Close dashboard search')} onClick={() => dialog.current?.close()}><X size={18} aria-hidden /></button>
        </div>
        {matches.length ? <ul className="command-results">
          {matches.map(result => <li key={result.view}><Link className="block rounded-lg px-3 py-2.5 text-sm hover:bg-white/10"
            href={`${serverPath}?view=${result.view}`} prefetch={false} onNavigate={() => dialog.current?.close()}>
            {result.label}
          </Link></li>)}
        </ul> : <p className="muted p-4 text-sm" role="status">{t('ไม่พบส่วนที่ตรงกับคำค้น', 'No dashboard sections match this search.')}</p>}
      </dialog>
    </>
  )
}
