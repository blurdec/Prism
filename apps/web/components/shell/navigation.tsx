'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Activity, ArrowRight, Boxes, ChevronRight, Coins, FlaskConical, Headphones, House,
  FileText, Gem, LogIn, Menu, Search, Shield, Terminal, Ticket, Trophy, UserPlus, X, Layers3,
} from 'lucide-react'
import { DiscordSupportLink } from './discord-support-link'

const destinations = [
  { href: '/', title: 'หน้าแรก', keywords: 'home prism', icon: House },
  { href: '/cards', title: 'คลังการ์ดสะสม', keywords: 'cards codex dust กาชา', icon: Layers3 },
  { href: '/commands', title: 'คู่มือคำสั่ง', keywords: 'slash commands permissions คูลดาวน์', icon: Terminal },
  { href: '/dashboard', title: 'แดชบอร์ดแอดมิน', keywords: 'dashboard discord admin เซิร์ฟเวอร์ จัดการ เข้าสู่ระบบ', icon: Shield },
] as const

const resources = [
  { href: '/leaderboard', title: 'กระดานอันดับ', keywords: 'leaderboard ranks levels guild เครดิต เลเวล', icon: Trophy },
  { href: '/status', title: 'สถานะระบบ', keywords: 'status latency uptime สถานะ', icon: Activity },
  { href: '/terms', title: 'ข้อกำหนดการใช้งาน', keywords: 'terms legal กฎหมาย', icon: FileText },
  { href: '/privacy', title: 'นโยบายความเป็นส่วนตัว', keywords: 'privacy data ลบข้อมูล', icon: Shield },
] as const

const pricingShortcut = { href: '/#pricing', title: 'แพ็กเกจ / พรีเมียม', keywords: 'pricing premium prism pro vote โหวต', icon: Gem } as const
const navigationPages = [...destinations, ...resources.slice(0, 2), pricingShortcut]

const demoShortcut = { href: '/#playground', title: 'ทดลองเล่น Prism', keywords: 'music gacha sandbox decorator เพลง มินิเกม ห้อง', icon: FlaskConical }

const guildSections = [
  { hash: 'overview', title: 'ภาพรวมสถิติเซิร์ฟเวอร์', keywords: 'overview analytics กราฟ', icon: Activity },
  { hash: 'decorator', title: 'จัดโครงสร้างห้อง', keywords: 'decorator theme cooldown', icon: Boxes },
  { hash: 'music', title: 'เพลงและบทบาทดีเจ', keywords: 'music dj player คิว', icon: Headphones },
  { hash: 'economy', title: 'เครดิต การ์ด และเลเวล', keywords: 'economy cards leveling xp', icon: Coins },
  { hash: 'tickets', title: 'Ticket และบันทึกเหตุการณ์', keywords: 'transcript logs ซัพพอร์ต', icon: Ticket },
  { hash: 'club', title: 'สิทธิ์ Prism Club', keywords: 'free premium entitlement subscription', icon: Shield },
] as const

function activeRoute(pathname: string) {
  return [...destinations, ...resources].find((item) => item.href === pathname)
    ?? destinations.find((item) => item.href !== '/' && pathname.startsWith(item.href + '/'))
}

export function Navigation({ supportInvite }: { supportInvite: string | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [menuAt, setMenuAt] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const menuOpen = menuAt === pathname
  const active = activeRoute(pathname)
  const pages = [
    ...destinations,
    demoShortcut,
    pricingShortcut,
    ...resources,
    ...(pathname.startsWith('/dashboard/') ? guildSections.map(({ hash, ...section }) => ({ ...section, href: `${pathname}#${hash}` })) : []),
  ]
  const matches = pages.filter((item) => (item.title + ' ' + item.keywords).toLowerCase().includes(query.trim().toLowerCase()))

  function openPalette() {
    if (!dialog.current || dialog.current.open) return
    setQuery('')
    setSelected(0)
    dialog.current.showModal()
    search.current?.focus()
  }

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        openPalette()
      }
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [])

  function go(href: string) {
    dialog.current?.close()
    setMenuAt(null)
    router.push(href)
  }

  function onSearchKey(event: KeyboardEvent<HTMLInputElement>) {
    if (matches.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setSelected((index) => (index + step + matches.length) % matches.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      const match = matches[selected]
      if (match) go(match.href)
    }
  }

  return <>
    <header className="site-header" data-support={supportInvite ? 'true' : undefined}>
      <div className="site-nav">
        <Link href="/" className="wordmark" aria-label="Prism หน้าแรก">
          <span className="brand-icon"><Activity size={20} strokeWidth={2.6} /></span>
          <span>Prism<span className="brand-period">.</span></span>
        </Link>
        <nav className="desktop-nav" aria-label="เมนูหลัก">
          {navigationPages.map((item) => <Link key={item.href} href={item.href} aria-current={active?.href === item.href ? 'page' : undefined}>{item.title}</Link>)}
        </nav>
        <div className="nav-actions">
          <button className="search-trigger" type="button" aria-label="ค้นหาและไปยังหน้าอื่น" aria-keyshortcuts="Control+K Meta+K" ref={trigger} onClick={openPalette}>
            <Search size={17} aria-hidden /><span>ค้นหา...</span><kbd aria-hidden>Ctrl K</kbd>
          </button>
          <div className="desktop-actions">
            {supportInvite && <DiscordSupportLink href={supportInvite} className="button">Discord ซัพพอร์ต</DiscordSupportLink>}
            <a className="button nav-invite" href="/invite"><UserPlus size={16} />เชิญบอท</a>
            <a className="button button-primary nav-login" href="/api/auth/discord"><LogIn size={16} />เข้าสู่ระบบ</a>
          </div>
          <button className="mobile-toggle" type="button" onClick={() => setMenuAt(menuOpen ? null : pathname)} aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav id="mobile-navigation" className="mobile-nav" aria-label="เมนูบนมือถือ" hidden={!menuOpen}>
        {navigationPages.map(({ href, title, icon: Icon }) => <Link key={href} href={href} onClick={() => setMenuAt(null)} aria-current={active?.href === href ? 'page' : undefined}><Icon size={17} />{title}</Link>)}
        <div className="mobile-actions">
          {supportInvite && <DiscordSupportLink href={supportInvite} className="button">Discord ซัพพอร์ต</DiscordSupportLink>}
          <a className="button" href="/invite" onClick={() => setMenuAt(null)}><UserPlus size={16} />เชิญบอท</a>
          <a className="button button-primary" href="/api/auth/discord" onClick={() => setMenuAt(null)}><LogIn size={16} />เข้าสู่ระบบ</a>
        </div>
      </nav>
    </header>
    {pathname !== '/' && <nav className="breadcrumbs" aria-label="เส้นทางหน้า">
      <Link href="/"><House size={14} />หน้าแรก</Link><ChevronRight size={13} />
      {active && active.href !== pathname
        ? <><Link href={active.href}>{active.title}</Link><ChevronRight size={13} /><span aria-current="page">จัดการเซิร์ฟเวอร์</span></>
        : <span aria-current="page">{active?.title ?? 'หน้าเว็บ'}</span>}
    </nav>}
    <dialog ref={dialog} className="command-dialog" aria-label="ค้นหาและไปยังหน้าอื่น" onClose={() => trigger.current?.focus()}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      <div className="command-inner">
        <div className="command-search">
          <Search size={21} aria-hidden />
          <input ref={search} aria-label="ค้นหาหน้า" placeholder="ค้นหาหน้า เพลง การ์ด หรือคำสั่ง" value={query}
            onChange={(event) => { setQuery(event.target.value); setSelected(0) }} onKeyDown={onSearchKey} />
          <button type="button" onClick={() => dialog.current?.close()} aria-label="ปิดการค้นหา"><X size={19} /></button>
        </div>
        <ul className="command-results">
          {matches.map(({ href, title, icon: Icon }, index) => <li key={href}>
            <button type="button" data-selected={selected === index} onClick={() => go(href)}><Icon size={18} />{title}<ArrowRight size={15} className="ml-auto" /></button>
          </li>)}
        </ul>
        {matches.length === 0 && <p className="muted px-4 pb-4" role="status">ไม่พบหน้าที่ตรงกับคำค้น</p>}
        <p className="sr-only" role="status">{matches[selected]?.title ?? ''}</p>
        <div className="command-hint">ใช้ปุ่มลูกศรเพื่อเลือก และ Enter เพื่อเปิดหน้า</div>
      </div>
    </dialog>
  </>
}

export function Footer({ supportInvite }: { supportInvite: string | null }) {
  return <footer className="footer">
    <div className="page-shell footer-inner">
      <div>
        <Link href="/" className="wordmark"><span className="brand-icon"><Activity size={18} aria-hidden /></span><span>Prism<span className="brand-period">.</span></span></Link>
        <p className="muted mt-2 text-sm">เครื่องมือสำหรับชุมชน Discord</p>
      </div>
      <nav aria-label="ลิงก์ส่วนท้าย" className="footer-links">
        <Link href="/cards">คลังการ์ดสะสม</Link>
        <Link href="/commands">คู่มือคำสั่ง</Link>
        <Link href={pricingShortcut.href}>{pricingShortcut.title}</Link>
        {supportInvite && <DiscordSupportLink href={supportInvite} className="inline-flex gap-1.5">Discord ซัพพอร์ต</DiscordSupportLink>}
        {resources.map(({ href, title }) => <Link key={href} href={href}>{title}</Link>)}
        <a href="/invite" className="inline-flex items-center gap-1.5 text-cyan-200"><UserPlus size={15} aria-hidden />เชิญบอท</a>
      </nav>
    </div>
  </footer>
}
