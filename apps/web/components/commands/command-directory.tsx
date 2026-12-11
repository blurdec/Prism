'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { availabilityLabels, type Availability } from '@/lib/product'
import { localize } from '@/lib/i18n'
import { useRef, useState } from 'react'
import { Bell, CalendarDays, Coins, Grid2X2, Headphones, Layers3, Music2, Route, ShieldCheck, Sparkles, Ticket, X } from 'lucide-react'
import { bitfield, botEmbed, categories, commands, type CategoryId, type Command } from './catalog'
import { CommandCard } from './command-card'

const filters = [
  { id: 'all', label: 'ทุกหมวด', en: 'All categories', icon: Grid2X2 },
  ...categories.map(category => ({ ...category, icon: {
    utility: Sparkles,
    music: Music2,
    economy: Coins,
    cards: Layers3,
    ticket: Ticket,
    moderation: ShieldCheck,
    voice: Headphones,
    events: CalendarDays,
    invites: Route,
    admin: Bell,
  }[category.id] })),
] as const

type CategoryFilter = CategoryId | 'all'
type StatusFilter = 'all' | Availability

const statusFilters = [
  { id: 'all', th: 'ทุกสถานะ', en: 'All statuses' },
  ...(['available', 'beta'] as const).map(id => ({ id, ...availabilityLabels[id] })),
] as const

function matchesStatus(command: Command, status: StatusFilter) {
  return status === 'all' || command.status === status
}

export function CommandDirectory() {
  const locale = useLocale()
  const t = (th: string, en: string) => localize(locale, th, en)
  const searchRef = useRef<HTMLInputElement>(null)
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CategoryFilter>('all')
  const [status, setStatus] = useState<StatusFilter>('all')
  const terms = query.trim().normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
  const results = commands.filter(command => {
    if (!matchesStatus(command, status)) return false
    const group = categories.find(group => group.id === command.category)
    const searchable = [command.name, command.syntax, command.description.th, command.description.en, typeof command.example === 'string' ? command.example : command.example[locale], group?.label, group?.en, command.condition?.th, command.condition?.en, command.cooldown?.th, command.cooldown?.en].join(' ').normalize('NFC').toLowerCase()
    return terms.every(term => searchable.includes(term))
  })
  const count = results.filter(command => category === 'all' || command.category === category).length

  function clearSearch() {
    setQuery('')
    searchRef.current?.focus()
  }

  function reset() {
    clearSearch()
    setCategory('all')
    setStatus('all')
  }

  return (
    <div className="cgrid">
      <div className="cats" role="group" aria-label={t('หมวดคำสั่ง', 'Command categories')}>
        {filters.map(({ id, label, en }) => (
          <button type="button" key={id} aria-pressed={category === id} className={category === id ? 'on' : undefined} onClick={() => setCategory(id)}>
            {t(label, en)}<span>{results.filter(command => id === 'all' || command.category === id).length}</span>
          </button>
        ))}
      </div>
      <div className="min-w-0">
        <div className="ctools">
          <label className="field"><svg aria-hidden="true"><use href="#i-search" /></svg>
            <input type="search" ref={searchRef} value={query} onChange={event => setQuery(event.target.value)}
              aria-label={t('ค้นหาคำสั่ง', 'Search commands')} placeholder={t('ค้นหาคำสั่ง', 'Search commands')} />
            {query && <button type="button" className="ib fui-clear" onClick={clearSearch} aria-label={t('ล้างข้อความค้นหา', 'Clear search')}><X size={15} aria-hidden="true" /></button>}
          </label>
          <div className="seg" role="group" aria-label={t('กรองสถานะคำสั่ง', 'Filter by command status')}>
            {statusFilters.map(option => <button key={option.id} type="button" className={status === option.id ? 'on' : undefined} aria-pressed={status === option.id} onClick={() => setStatus(option.id)}>{option[locale]}</button>)}
          </div>
        </div>
        <p className="m" aria-live="polite">{t(`พบ ${count} จาก ${commands.length} คำสั่ง`, `${count} OF ${commands.length} COMMANDS`)}</p>
        {count === 0 ? (
          <div className="panel" style={{ padding: 28, color: 'var(--dim)' }}>
            {t('ไม่พบคำสั่งที่ตรงกัน ลองคำอื่นหรือล้างตัวกรอง', 'No commands match. Try another word or clear the filters.')}{' '}
            <button type="button" className="btn sm" onClick={reset}>{t('ล้างตัวกรอง', 'Clear filters')}</button>
          </div>
        ) : categories.filter(group => category === 'all' || group.id === category).map(group => {
          const groupCommands = results.filter(command => command.category === group.id)
          if (!groupCommands.length) return null
          return (
            <section key={group.id} aria-label={t(group.label, group.en)}>
              <div className="cgh"><span>{t(group.label, group.en)}</span><span className="m">{groupCommands.length}</span></div>
              <div className="clist">{groupCommands.map(command => <CommandCard key={command.name} command={command} tag={group.en} />)}</div>
            </section>
          )
        })}
        <p className="note" style={{ marginTop: 22 }}>
          {t('ป้าย Beta หมายถึงยังไม่ได้ทดสอบในเซิร์ฟเวอร์จริง สิทธิ์ที่แสดงเป็นสิทธิ์ระดับเซิร์ฟเวอร์และอาจต่างกันในแต่ละห้อง · แจ้งเตือนไลฟ์และบันทึกเหตุการณ์ตั้งค่าในแดชบอร์ด ไม่ต้องใช้คำสั่ง', 'Beta means a command has not yet been checked in a live server. Permissions shown are for server use and can vary by channel. Live alerts and logs are set up in the dashboard; no command needed.')}
          {' '}Embed: <code>{botEmbed.join(', ')}</code> (Bitfield <code>{bitfield(botEmbed)}</code>)
        </p>
      </div>
    </div>
  )
}
