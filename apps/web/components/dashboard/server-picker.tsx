'use client'

import { useState } from 'react'
import Link from '@/components/i18n/link'
import { localize, type Locale } from '@/lib/i18n'
import type { DashboardGuild } from '@/types/dashboard'

const grads = ['linear-gradient(135deg,#7ff3ff,#8c9bff)', 'linear-gradient(135deg,#b48cff,#ff7bd8)', 'linear-gradient(135deg,#8cc4ff,#b48cff)',
  'linear-gradient(135deg,#ffd76a,#ff7bd8)', 'linear-gradient(135deg,#6cf0b0,#7ff3ff)', 'linear-gradient(135deg,#8c9bff,#ff7bd8)']
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => [...word][0]).join('').toUpperCase() || '#'

/** The concept's server grid: one `.panel.srv` card per server, installed servers first. */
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
  const rank = (guild: DashboardGuild) => guild.botPresence === 'installed' ? 0 : guild.botPresence ? 2 : 1
  const matches = guilds.filter(guild => guild.name.normalize('NFC').toLowerCase().includes(search) || (search.length >= 4 && guild.id.includes(search)))
    .map((guild, index) => ({ guild, index })).sort((a, b) => rank(a.guild) - rank(b.guild) || a.index - b.index).map(item => item.guild)
  // Servers made from Discord's default template often share a name ("Someone's server"); show the end of the ID to tell them apart.
  const nameCounts = new Map<string, number>()
  for (const guild of guilds) nameCounts.set(guild.name, (nameCounts.get(guild.name) ?? 0) + 1)
  const format = new Intl.NumberFormat(locale)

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
      <div className="sgrid">
        {matches.map((guild, index) => {
          const installed = guild.botPresence === 'installed'
          const needsInvite = guild.botPresence === 'not-installed'
          const selected = guild.id === invitedGuildId
          const detail = [installed ? t('ติดตั้ง Prism แล้ว', 'Prism installed') : needsInvite ? t('ยังไม่ได้ติดตั้ง Prism', 'Prism not installed') : t('ยังยืนยันสถานะบอทไม่ได้', 'Bot status unverified'),
            guild.manager ? t('ผู้จัดการ Prism', 'Prism Manager') : '', (nameCounts.get(guild.name) ?? 0) > 1 ? `ID …${guild.id.slice(-5)}` : ''].filter(Boolean).join(' · ')
          const content = <>
            <div className="top">
              <span className="ic" style={{ background: guild.iconUrl ? `center/cover url(${JSON.stringify(guild.iconUrl)})` : grads[index % grads.length] }} aria-hidden="true">
                {guild.iconUrl ? '' : initials(guild.name)}
              </span>
              <div className="min-w-0"><h3 className="[overflow-wrap:anywhere]">{guild.name}</h3><p>{detail}</p></div>
            </div>
            <div className="foot">
              <span>{needsInvite ? t('ยังไม่ได้เพิ่ม', 'Not added yet') : embedView ? t('เปิด Embed', 'Open editor') : t('จัดการ', 'Manage')}</span>
              {installed ? <span className="chip ok"><i />{selected ? t('เพิ่งเชิญ', 'Just added') : t('เพิ่ม Prism แล้ว', 'Prism added')}</span>
                : needsInvite ? <span className="chip cy">{t('เชิญ Prism', 'Invite Prism')}</span>
                : <span className="chip mu">{t('ยังไม่ยืนยัน', 'Unverified')}</span>}
            </div>
          </>
          const className = `panel srv${selected ? ' fui-picked' : ''}`
          return needsInvite
            ? <a key={guild.id} href={`${inviteUrl}?guild_id=${guild.id}`} className={className}>{content}</a>
            : <Link key={guild.id} href={`/dashboard/${guild.id}${embedView ? '?view=embeds' : ''}`} className={className} prefetch={false}>{content}</Link>
        })}
      </div>
    </section>
  )
}
