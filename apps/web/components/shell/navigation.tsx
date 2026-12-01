'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Activity, ArrowRight, Boxes, ChevronDown, ChevronRight, Coins, FlaskConical, Headphones, House,
  FileText, Gem, LogIn, Menu, Search, Shield, Terminal, Ticket, Trophy, UserPlus, X, Layers3,
} from 'lucide-react'
import { DiscordSupportLink } from './discord-support-link'
import { VoteLink } from './vote-link'

const features = [
  { href: '/features/music', title: 'ระบบเพลงและซาวด์แล็บ', keywords: 'music sound lab filters lavalink', icon: Headphones },
  { href: '/cards', title: 'กาชาและคลังการ์ดสะสม', keywords: 'cards codex dust กาชา', icon: Layers3 },
  { href: '/features/rooms', title: 'จัดห้องอัตโนมัติ', keywords: 'rooms decorator channels ห้อง', icon: Boxes },
  { href: '/features/tickets', title: 'ระบบทิกเก็ตซัพพอร์ต', keywords: 'tickets support transcript', icon: Ticket },
] as const

const resources = [
  { href: '/commands', title: 'คู่มือคำสั่ง', keywords: 'slash commands permissions คูลดาวน์', icon: Terminal },
  { href: '/faq', title: 'สิทธิ์ที่บอทขอ & FAQ', keywords: 'permissions faq administrator ช่วยเหลือ', icon: Shield },
  { href: '/status', title: 'สถานะระบบ', keywords: 'status latency uptime สถานะ', icon: Activity },
] as const

const demo = { href: '/demo', title: 'ทดลองเล่น', keywords: 'music gacha sandbox decorator เพลง มินิเกม ห้อง', icon: FlaskConical } as const
const pricing = { href: '/premium', title: 'แพ็กเกจ', keywords: 'pricing premium prism pro vote โหวต', icon: Gem } as const
const dashboard = { href: '/dashboard', title: 'แดชบอร์ดแอดมิน', keywords: 'dashboard discord admin เซิร์ฟเวอร์ จัดการ เข้าสู่ระบบ', icon: Shield } as const
const otherPages = [
  dashboard,
  { href: '/leaderboard', title: 'กระดานอันดับ', keywords: 'leaderboard ranks levels guild เครดิต เลเวล', icon: Trophy },
  { href: '/terms', title: 'ข้อกำหนดการใช้งาน', keywords: 'terms legal กฎหมาย', icon: FileText },
  { href: '/privacy', title: 'นโยบายความเป็นส่วนตัว', keywords: 'privacy data ลบข้อมูล', icon: Shield },
] as const
const pages = [{ href: '/', title: 'หน้าแรก', keywords: 'home prism', icon: House }, ...features, demo, ...resources, pricing, ...otherPages]

type Destination = (typeof pages)[number]

function PrimaryLinks({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  function navLink({ href, title, icon: Icon }: Destination) {
    return <Link key={href} href={href} onClick={onNavigate} aria-current={pathname === href ? 'page' : undefined}>
      <Icon size={16} aria-hidden="true" />{title}
    </Link>
  }

  return <>
    <details className="nav-group" name="prism-navigation">
      <summary data-active={features.some(({ href }) => href === pathname)}>ฟีเจอร์<ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="nav-submenu">{features.map(navLink)}</div>
    </details>
    {navLink(demo)}
    <details className="nav-group" name="prism-navigation">
      <summary data-active={resources.some(({ href }) => href === pathname)}>คู่มือ & ช่วยเหลือ<ChevronDown size={15} aria-hidden="true" /></summary>
      <div className="nav-submenu">{resources.map(navLink)}</div>
    </details>
    {navLink(pricing)}
    <VoteLink className="nav-vote">โหวต Top.gg</VoteLink>
  </>
}

const guildSections = [
  { hash: 'overview', title: 'ภาพรวมสถิติเซิร์ฟเวอร์', keywords: 'overview analytics กราฟ', icon: Activity },
  { hash: 'decorator', title: 'จัดโครงสร้างห้อง', keywords: 'decorator theme cooldown', icon: Boxes },
  { hash: 'music', title: 'เพลงและบทบาทดีเจ', keywords: 'music dj player คิว', icon: Headphones },
  { hash: 'economy', title: 'เครดิต การ์ด และเลเวล', keywords: 'economy cards leveling xp', icon: Coins },
  { hash: 'tickets', title: 'Ticket และบันทึกเหตุการณ์', keywords: 'transcript logs ซัพพอร์ต', icon: Ticket },
  { hash: 'club', title: 'สิทธิ์ Prism Club', keywords: 'free premium entitlement subscription', icon: Shield },
] as const

function activeRoute(pathname: string) {
  return pages.find((item) => item.href === pathname)
    ?? (pathname.startsWith('/dashboard/') ? dashboard : undefined)
}

export function Navigation({ supportInvite }: { supportInvite: string | null }) {
  const pathname = usePathname()
  const router = useRouter()
  const header = useRef<HTMLElement>(null)
  const mobileTrigger = useRef<HTMLButtonElement>(null)
  const dialog = useRef<HTMLDialogElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const [menuAt, setMenuAt] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [selected, setSelected] = useState(0)
  const menuOpen = menuAt === pathname
  const active = activeRoute(pathname)
  const palettePages = [
    ...pages,
    ...(pathname.startsWith('/dashboard/') ? guildSections.map(({ hash, ...section }) => ({ ...section, href: `${pathname}#${hash}` })) : []),
  ]
  const matches = palettePages.filter((item) => (item.title + ' ' + item.keywords).toLowerCase().includes(query.trim().toLowerCase()))

  function closeNavigation() {
    header.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((group) => { group.open = false })
    setMenuAt(null)
  }

  function openPalette() {
    if (!dialog.current || dialog.current.open) return
    closeNavigation()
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
    function dismissOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !header.current?.contains(event.target)) closeNavigation()
    }
    window.addEventListener('pointerdown', dismissOnOutsidePointer)
    window.addEventListener('keydown', shortcut)
    return () => {
      window.removeEventListener('pointerdown', dismissOnOutsidePointer)
      window.removeEventListener('keydown', shortcut)
    }
  }, [])

  function go(href: string) {
    dialog.current?.close()
    closeNavigation()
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
    <header ref={header} className="site-header" data-support={supportInvite ? 'true' : undefined}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        const group = event.target instanceof Element ? event.target.closest<HTMLDetailsElement>('details[open]') : null
        if (group) {
          group.open = false
          group.querySelector('summary')?.focus()
        } else if (menuOpen) {
          closeNavigation()
          mobileTrigger.current?.focus()
        }
      }}>
      <div className="site-nav">
        <Link href="/" className="wordmark" aria-label="Prism หน้าแรก">
          <span className="brand-icon"><Activity size={20} strokeWidth={2.6} /></span>
          <span>Prism<span className="brand-period">.</span></span>
        </Link>
        <nav className="desktop-nav" aria-label="เมนูหลัก">
          <PrimaryLinks pathname={pathname} onNavigate={closeNavigation} />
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
          <button className="mobile-toggle" type="button" ref={mobileTrigger} onClick={() => menuOpen ? closeNavigation() : setMenuAt(pathname)} aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? 'ปิดเมนู' : 'เปิดเมนู'}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav id="mobile-navigation" className="mobile-nav" aria-label="เมนูบนมือถือ" hidden={!menuOpen}>
        {menuOpen && <PrimaryLinks pathname={pathname} onNavigate={closeNavigation} />}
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
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {[features[1], demo, ...resources, pricing, ...otherPages].map(({ href, title }) => <Link key={href} href={href}>{title}</Link>)}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-zinc-200">ชุมชน</span>
          <VoteLink className="inline-flex gap-1.5">Top.gg</VoteLink>
          {supportInvite && <DiscordSupportLink href={supportInvite} className="inline-flex gap-1.5">Discord ซัพพอร์ต</DiscordSupportLink>}
          <a href="/invite" className="inline-flex items-center gap-1.5 text-cyan-200"><UserPlus size={15} aria-hidden />เชิญบอท</a>
        </div>
      </nav>
    </div>
  </footer>
}
