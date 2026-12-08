'use client'

import { useState } from 'react'
import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import type { DashboardGuild } from '@/types/dashboard'

const grads = ['linear-gradient(135deg,#7ff3ff,#8c9bff)', 'linear-gradient(135deg,#b48cff,#ff7bd8)', 'linear-gradient(135deg,#8cc4ff,#b48cff)',
  'linear-gradient(135deg,#ffd76a,#ff7bd8)', 'linear-gradient(135deg,#6cf0b0,#7ff3ff)', 'linear-gradient(135deg,#8c9bff,#ff7bd8)']
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]).join('').toUpperCase() || '#'

/** The concept's server grid, split into groups: servers with Prism (manage), servers that need an invite, and unverified ones. */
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
    { key: 'installed', presence: 'installed', title: t('พร้อมจัดการ', 'Ready to manage'),
      hint: embedView ? t('เลือกเซิร์ฟเวอร์เพื่อเปิดตัวแก้ไข Embed', 'Pick a server to open the embed editor.') : t('Prism อยู่ในเซิร์ฟเวอร์เหล่านี้แล้ว เลือกเพื่อเปิดแดชบอร์ด', 'Prism is already in these servers. Pick one to open its dashboard.') },
    { key: 'invite', presence: 'not-installed', title: t('เชิญ Prism ก่อน', 'Invite Prism first'),
      hint: t('คุณจัดการเซิร์ฟเวอร์เหล่านี้ได้ แต่ยังไม่มี Prism กดเพื่อเชิญผ่าน Discord', 'You can manage these servers, but Prism isn\u2019t in them yet. Click one to invite it through Discord.') },
    { key: 'unverified', presence: undefined, title: t('ยังตรวจสอบไม่ได้', 'Couldn\u2019t check'),
      hint: t('Discord ยังไม่ตอบว่ามี Prism อยู่หรือไม่ ลองเปิดดูหรือรีเฟรชหน้าอีกครั้ง', 'Discord didn\u2019t say whether Prism is here. Open it to check, or refresh the page.') },
  ] as const

  const card = (guild: DashboardGuild, index: number) => {
    const installed = guild.botPresence === 'installed'
    const needsInvite = guild.botPresence === 'not-installed'
    const selected = guild.id === invitedGuildId
    const detail = [guild.manager ? t('ผู้จัดการ Prism', 'Prism Manager') : t('ผู้ดูแลเซิร์ฟเวอร์', 'Server admin'),
      (nameCounts.get(guild.name) ?? 0) > 1 ? `ID …${guild.id.slice(-5)}` : ''].filter(Boolean).join(' · ')
    const content = <>
      <div className="top">
        <span className="ic" style={{ background: guild.iconUrl ? `center/cover url(${JSON.stringify(guild.iconUrl)})` : grads[index % grads.length] }} aria-hidden="true">
          {guild.iconUrl ? '' : initials(guild.name)}
        </span>
        <div className="min-w-0"><h3 className="[overflow-wrap:anywhere]">{guild.name}</h3><p>{detail}</p></div>
      </div>
      <div className="foot">
        <span>{needsInvite ? t('เชิญเข้าเซิร์ฟเวอร์ →', 'Invite to server →') : embedView ? t('เปิดตัวแก้ไข →', 'Open editor →') : t('เปิดแดชบอร์ด →', 'Open dashboard →')}</span>
        {installed ? <span className="chip ok"><i />{selected ? t('เพิ่งเชิญ', 'Just added') : t('ออนไลน์', 'Online')}</span>
          : needsInvite ? <span className="chip cy">{t('ยังไม่มีบอท', 'No bot yet')}</span>
          : <span className="chip mu">{t('ไม่ทราบสถานะ', 'Unknown')}</span>}
      </div>
    </>
    const className = `panel srv${selected ? ' fui-picked' : ''}`
    return needsInvite
      ? <a key={guild.id} href={`${inviteUrl}?guild_id=${guild.id}`} className={className}>{content}</a>
      : <Link key={guild.id} href={`/dashboard/${guild.id}${embedView ? '?view=embeds' : ''}`} className={className} prefetch={false}>{content}</Link>
  }

  return (
    <section aria-label={t('เซิร์ฟเวอร์ของคุณ', 'Your servers')}>
      {guilds.length > 6 && (
        <div className="fui-sfind">
          <label className="field"><svg aria-hidden="true"><use href="#i-search" /></svg>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={searchLabel} aria-label={searchLabel} />
          </label>
          <p className="m" role="status">{search
            ? t(`พบ ${format.format(matches.length)} จาก ${format.format(guilds.length)}`, `${format.format(matches.length)} OF ${format.format(guilds.length)} SERVERS`)
            : t(`${format.format(guilds.length)} เซิร์ฟเวอร์`, `${format.format(guilds.length)} SERVERS`)}</p>
        </div>
      )}
      {matches.length === 0 && <p className="note">{t('ไม่พบชื่อเซิร์ฟเวอร์ที่ตรงกับคำค้น', 'No server names match your search.')}</p>}
      {groups.map(group => {
        const servers = matches.filter(guild => guild.botPresence === group.presence)
        if (!servers.length) return null
        return (
          <section key={group.key} className="fui-sgroup" aria-labelledby={`sg-${group.key}`}>
            <div className="fui-sghd">
              <h2 id={`sg-${group.key}`}>{group.title}<span className="m">{format.format(servers.length)}</span></h2>
              <p>{group.hint}</p>
            </div>
            <div className="sgrid">{servers.map(card)}</div>
          </section>
        )
      })}
    </section>
  )
}
