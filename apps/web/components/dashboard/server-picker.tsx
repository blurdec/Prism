'use client'

import { useState } from 'react'
import { Search } from 'lucide-react'
import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import type { DashboardGuild } from '@/types/dashboard'
import styles from './dashboard.module.css'
import { ServerMark } from './server-mark'

export function ServerPicker({ guilds, locale, inviteUrl, embedView, invitedGuildId }: {
  guilds: DashboardGuild[]
  locale: Locale
  inviteUrl: string
  embedView: boolean
  invitedGuildId?: string
}) {
  const [query, setQuery] = useState('')
  const t = (th: string, en: string) => localize(locale, th, en)
  const searchLabel = t('ค้นหาเซิร์ฟเวอร์', 'Search servers')
  const search = query.trim().normalize('NFC').toLowerCase()
  const matches = guilds.filter(guild => guild.name.normalize('NFC').toLowerCase().includes(search) || (search.length >= 4 && guild.id.includes(search)))
  // Servers made from Discord's default template often share a name ("Someone's server"); show the end of the ID to tell them apart.
  const nameCounts = new Map<string, number>()
  for (const guild of guilds) nameCounts.set(guild.name, (nameCounts.get(guild.name) ?? 0) + 1)
  const format = new Intl.NumberFormat(locale)
  const groups = [
    { id: 'installed', title: t('เลือกเซิร์ฟเวอร์', 'Choose a server'), status: t('ติดตั้ง Prism แล้ว', 'Prism installed') },
    { id: 'not-installed', title: t('เชิญ Prism', 'Add Prism'), status: t('ยังไม่ได้ติดตั้ง Prism', 'Prism not installed') },
    { id: undefined, title: t('สถานะยังไม่ยืนยัน', 'Status unverified'), status: t('ยังยืนยันสถานะบอทไม่ได้', 'Bot status unverified') },
  ] as const

  return (
    <section aria-labelledby="server-list" className="space-y-5">
      <div className="space-y-3">
        <h2 id="server-list" className="text-base font-semibold">{t('เซิร์ฟเวอร์ของคุณ', 'Your servers')}</h2>
        <label className="relative block sm:max-w-md">
          <span className="sr-only">{searchLabel}</span>
          <Search className="muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" size={17} aria-hidden />
          <input type="search" className="field min-h-11 w-full pl-10!" value={query}
            onChange={event => setQuery(event.target.value)} placeholder={searchLabel} />
        </label>
        <p className="muted text-sm tabular-nums" role="status">
          {search
            ? t(`พบ ${format.format(matches.length)} จาก ${format.format(guilds.length)} เซิร์ฟเวอร์`, `${format.format(matches.length)} of ${format.format(guilds.length)} servers`)
            : t(`${format.format(guilds.length)} เซิร์ฟเวอร์`, `${format.format(guilds.length)} ${guilds.length === 1 ? 'server' : 'servers'}`)}
        </p>
      </div>
      {matches.length === 0 && <p className="muted text-sm">{t('ไม่พบชื่อเซิร์ฟเวอร์ที่ตรงกับคำค้น', 'No server names match your search.')}</p>}
      {groups.map(group => {
        const servers = matches.filter(guild => guild.botPresence === group.id)
        if (!servers.length) return null
        const headingId = `server-group-${group.id ?? 'unverified'}`
        const needsInvite = group.id === 'not-installed'
        const action = needsInvite ? t('เชิญ', 'Invite')
          : embedView ? t('เปิด Embed', 'Open editor')
            : group.id === 'installed' ? t('จัดการ', 'Manage') : t('เปิดแดชบอร์ด', 'Open dashboard')
        return (
          <section key={headingId} aria-labelledby={headingId} className="space-y-3">
            <h3 id={headingId} className="muted flex items-baseline gap-2 text-sm font-medium">
              {group.title}{' '}<span className="tabular-nums">{format.format(servers.length)}</span>
            </h3>
            <ul className="grid gap-2.5 lg:grid-cols-2">
              {servers.map(guild => {
                const selected = guild.id === invitedGuildId
                const className = `${styles.serverCard} ${selected ? styles.inviteResult : ''}`
                const content = <>
                  <ServerMark iconUrl={guild.iconUrl} />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-medium leading-snug [overflow-wrap:anywhere]">{guild.name}</span>
                    <span className="muted mt-1 block text-xs">
                      <span className={styles.serverPresence} data-presence={group.id} aria-hidden />
                      {group.status}{guild.manager && ` · ${t('ผู้จัดการ Prism', 'Prism Manager')}`}
                      {(nameCounts.get(guild.name) ?? 0) > 1 && <span title={guild.id}>{` · ID …${guild.id.slice(-5)}`}</span>}
                    </span>
                  </span>
                  {selected && <span className="sr-only">{t('เซิร์ฟเวอร์ที่เชิญ Prism', 'Server you invited Prism to')}</span>}
                  <span className={styles.serverAction} data-primary={group.id === 'installed'}>{action}</span>
                </>
                return (
                  <li key={guild.id} className="min-w-0">
                    {needsInvite
                      ? <a href={`${inviteUrl}?guild_id=${guild.id}`} className={className}>{content}</a>
                      : <Link href={`/dashboard/${guild.id}${embedView ? '?view=embeds' : ''}`} className={className} prefetch={false}>{content}</Link>}
                  </li>
                )
              })}
            </ul>
          </section>
        )
      })}
    </section>
  )
}
