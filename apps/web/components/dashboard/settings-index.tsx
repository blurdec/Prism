'use client'

import { useCallback, useRef, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import styles from './dashboard.module.css'
import { useSettingsShortcut } from './use-settings-shortcut'

type SettingsGroup = {
  label: string
  items: { href: string; label: string; keywords: string }[]
}

export function SettingsIndex({ groups, locale }: { groups: SettingsGroup[]; locale: Locale }) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const focusSearch = useCallback(() => input.current?.focus(), [])
  useSettingsShortcut(focusSearch)
  const [category, setCategory] = useState('')
  const t = (th: string, en: string) => localize(locale, th, en)
  const search = query.trim().toLocaleLowerCase()
  const results = groups
    .filter(group => !category || group.label === category)
    .map(group => ({
      ...group,
      items: group.items.filter(item =>
        [item.label, item.keywords, group.label].some(value => value.toLocaleLowerCase().includes(search)),
      ),
    }))
    .filter(group => group.items.length > 0)
  const count = results.reduce((total, group) => total + group.items.length, 0)

  return (
    <div className="min-w-0 space-y-5">
      <div className={styles.featureFilters}>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          {t('ค้นหาการตั้งค่า', 'Search settings')}
          <input ref={input} type="search" aria-keyshortcuts="Control+K Meta+K" className="field min-h-11 w-full" value={query} onChange={event => setQuery(event.target.value)} />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          {t('หมวดหมู่', 'Category')}
          <select className="field min-h-11 w-full" value={category} onChange={event => setCategory(event.target.value)}>
            <option value="">{t('ทุกหมวดหมู่', 'All categories')}</option>
            {groups.filter(group => group.items.length > 0).map(group => (
              <option key={group.label}>{group.label}</option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted text-sm" role="status">{count === 0
        ? t('ไม่พบหน้าที่ตรงกับตัวกรอง', 'No pages match these filters.')
        : t(`พบ ${count} หน้า`, count === 1 ? '1 page' : `${count} pages`)}</p>
      {results.map(group => (
        <section key={group.label} className="space-y-2">
          <h2 className="fui-settings-heading">{group.label}</h2>
          <ul className={styles.featureGrid}>
            {group.items.map(item => (
              <li key={item.href}>
                <Link href={item.href} className="fui-setting-link" prefetch={false}>
                  {item.label}
                  <ChevronRight size={16} aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}
