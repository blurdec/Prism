'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { useRef, useState } from 'react'
import { Bell, Coins, Grid2X2, LayoutTemplate, Layers3, ListFilter, Music2, Search, Ticket, X } from 'lucide-react'
import { bitfield, botEmbed, categories, commands, type CategoryId, type Command } from './catalog'
import { CommandCard } from './command-card'

const filters = [
  { id: 'all', label: 'ทุกหมวด', en: 'All categories', icon: Grid2X2 },
  ...categories.map(category => ({ ...category, icon: {
    music: Music2,
    economy: Coins,
    cards: Layers3,
    decorator: LayoutTemplate,
    ticket: Ticket,
    admin: Bell,
  }[category.id] })),
] as const

type CategoryFilter = CategoryId | 'all'
type StatusFilter = 'all' | 'handled' | 'planned'

const statusFilters = [
  { id: 'all', th: 'ทุกสถานะ', en: 'All statuses' },
  { id: 'handled', th: 'มีตัวจัดการแล้ว', en: 'Handler implemented' },
  { id: 'planned', th: 'ตามแผนและข้อเสนอ', en: 'Planned or proposed' },
] as const

function matchesStatus(command: Command, status: StatusFilter) {
  if (status === 'all') return true
  return status === 'handled' ? command.status === 'handled' : command.status !== 'handled'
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
    const searchable = [command.name, command.description.th, command.description.en, typeof command.example === 'string' ? command.example : command.example[locale], group?.label, group?.en, command.condition?.th, command.condition?.en, command.cooldown?.th, command.cooldown?.en].join(' ').normalize('NFC').toLowerCase()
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
    <div className="grid items-start gap-x-8 gap-y-5 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-y-0">
      <div className="panel grid gap-3 rounded-xl! border-white/10! bg-white/[0.035]! p-3! sm:grid-cols-[minmax(0,1fr)_12.5rem] lg:col-start-2 lg:row-start-1">
        <div className="relative min-w-0">
          <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-cyan-300" aria-hidden="true" />
          <input className="field min-h-11 w-full border-white/15! bg-black/35! pr-11! pl-10! focus-visible:outline-cyan-300 [&::-webkit-search-cancel-button]:hidden" type="search" ref={searchRef} value={query}
            onChange={event => setQuery(event.target.value)} aria-label={t('ค้นหาคำสั่ง', 'Search commands')}
            placeholder={t('ค้นหาคำสั่ง เช่น /play หรือ เครดิต', 'Search commands, e.g. /play or credits')} />
          {query && (
            <button type="button" onClick={clearSearch} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-md text-zinc-300 hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-cyan-300" aria-label={t('ล้างข้อความค้นหา', 'Clear search')}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="relative min-w-0">
          <ListFilter size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-indigo-300" aria-hidden="true" />
          <select className="field min-h-11 w-full border-white/15! bg-black/35! pl-10! text-sm focus-visible:outline-cyan-300" value={status}
            onChange={event => setStatus(event.target.value as StatusFilter)} aria-label={t('กรองสถานะคำสั่ง', 'Filter by command status')}>
            {statusFilters.map(option => <option key={option.id} value={option.id}>{option[locale]}</option>)}
          </select>
        </div>
      </div>

      <aside className="lg:sticky lg:top-24 lg:col-start-1 lg:row-span-2 lg:row-start-1">
        <h2 className="mb-3 px-1 text-sm font-semibold text-zinc-200">{t('หมวดคำสั่ง', 'Command categories')}</h2>
        <div className="flex flex-wrap gap-2 lg:grid lg:gap-1 lg:rounded-xl lg:border lg:border-white/10 lg:bg-white/[0.025] lg:p-1.5" role="group" aria-label={t('หมวดคำสั่ง', 'Command categories')}>
          {filters.map(({ id, label, en, icon: Icon }) => {
            const total = results.filter(command => id === 'all' || command.category === id).length
            return (
              <button type="button" key={id} aria-pressed={category === id}
                onClick={() => setCategory(id)}
                className={`flex min-h-11 items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 ${category === id ? 'border-indigo-400/40 bg-indigo-400/15 text-indigo-100' : 'border-white/10 bg-white/[0.025] text-zinc-300 hover:bg-white/[0.055] lg:border-transparent lg:bg-transparent lg:hover:bg-white/[0.055]'}`}>
                <span className="flex min-w-0 items-center gap-2.5">
                  <Icon size={17} className={`shrink-0 ${category === id ? 'text-cyan-200' : 'text-zinc-400'}`} aria-hidden="true" />
                  <span>{t(label, en)}</span>
                </span>
                <span className="min-w-5 rounded-md bg-black/25 px-1 text-center font-mono text-xs tabular-nums text-zinc-300">{total}</span>
              </button>
            )
          })}
        </div>
      </aside>

      <div className="min-w-0 lg:col-start-2 lg:row-start-2">
        <p aria-live="polite" className="muted mt-4 text-sm">{t(`พบ ${count} จาก ${commands.length} คำสั่ง`, `${count} of ${commands.length} commands`)}</p>
        <p className="muted mt-2 text-sm leading-relaxed">
          {t('คำสั่งตามพิมพ์เขียวและรูปแบบที่เสนออยู่ในแผนพัฒนา สิทธิ์ที่แสดงอ้างอิงการใช้คำสั่งในเซิร์ฟเวอร์และต้องตรวจตามสิทธิ์จริงในแต่ละห้อง', 'Specified and proposed commands are still on the roadmap. The permissions shown are for server use and can vary by channel.')}
        </p>

        {count === 0 ? (
          <section className="panel mt-5 rounded-xl! border-white/10! bg-white/[0.025]! p-7 text-center">
            <Search size={22} className="mx-auto text-indigo-300" aria-hidden="true" />
            <h2 className="mt-3 text-lg font-semibold">{t('ไม่พบคำสั่งที่ตรงกับตัวกรอง', 'No commands match these filters')}</h2>
            <p className="muted mt-2 text-sm">{t('ลองใช้คำค้นสั้นลงหรือเลือกหมวดอื่น', 'Try a shorter search or choose another category.')}</p>
            <button type="button" className="button mt-4" onClick={reset}>{t('ล้างตัวกรอง', 'Clear filters')}</button>
          </section>
        ) : (
          <div className="mt-6 space-y-8">
            {categories.filter(group => category === 'all' || group.id === category).map(group => {
              const groupCommands = results.filter(command => command.category === group.id)
              if (!groupCommands.length) return null
              return (
                <section key={group.id} aria-labelledby={`commands-${group.id}`}>
                  <div className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-b border-white/10 pb-3">
                    <h2 id={`commands-${group.id}`} className="text-xl font-semibold">{t(group.label, group.en)}</h2>
                  </div>
                  <div className="grid gap-2.5">
                    {groupCommands.map(command => <CommandCard key={command.name} command={command} />)}
                  </div>
                </section>
              )
            })}
          </div>
        )}

        {(category === 'all' || category === 'admin') && !terms.length && status !== 'handled' && (
          <section className="panel mt-7 flex gap-3 rounded-xl! border-white/10! bg-white/[0.035]! p-4! sm:p-5!">
            <Bell size={19} className="mt-0.5 shrink-0 text-indigo-300" aria-hidden="true" />
            <div>
              <h2 className="font-semibold">{t('ประกาศไลฟ์และบันทึกเหตุการณ์', 'Livestream announcements and logs')}</h2>
              <p className="muted mt-1 text-sm leading-relaxed">
                {t('พิมพ์เขียวระบุให้ผู้ดูแลเชื่อมบัญชี YouTube, Twitch และ TikTok แล้วเลือกห้องปลายทาง รวมถึงตั้งค่าบันทึกเหตุการณ์ผ่านแดชบอร์ด', 'The plan lets administrators connect YouTube, Twitch, and TikTok accounts, select a channel, and configure logs in the dashboard.')}
                {' '}
                {t('ข้อความแจ้งเตือนแบบ Embed ต้องใช้สิทธิ์', 'Embedded notifications need these permissions')} <code className="wrap-anywhere font-mono">{botEmbed.join(', ')}</code> {t('ในห้องปลายทาง', 'in the destination channel')} (Bitfield <code className="font-mono text-cyan-200">{bitfield(botEmbed)}</code>). {t('ระบบใช้รหัสไลฟ์หรือวิดีโอเพื่อป้องกันการแจ้งเตือนซ้ำ', 'Stream or video IDs prevent duplicate notifications.')}
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
