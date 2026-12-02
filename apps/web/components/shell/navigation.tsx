'use client'

import Link from '@/components/i18n/link'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, localizePath, pagePath, type Locale } from '@/lib/i18n'
import { usePathname, useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import {
  Activity, ArrowRight, BellRing, Boxes, ChevronRight, Coins, Headphones, House,
  FileText, Gem, LogIn, Menu, MessageSquareText, Search, Shield, Terminal, Ticket, Trophy, UserPlus, X, Layers3,
} from 'lucide-react'
import { DiscordSupportLink } from './discord-support-link'
import { VoteLink } from './vote-link'
import { PrismMark } from './prism-mark'
import { useDiscordPopup } from './use-discord-popup'

const features = [
  { href: '/features/music', title: { th: 'ระบบเพลงและซาวด์แล็บ', en: 'Music & Sound Lab' }, keywords: 'music sound lab filters lavalink', icon: Headphones },
  { href: '/cards', title: { th: 'กาชาและคลังการ์ดสะสม', en: 'Gacha & Card Codex' }, keywords: 'cards codex dust กาชา', icon: Layers3 },
  { href: '/features/rooms', title: { th: 'จัดห้องอัตโนมัติ', en: 'Room setup' }, keywords: 'rooms decorator channels ห้อง', icon: Boxes },
  { href: '/features/tickets', title: { th: 'ระบบทิกเก็ตซัพพอร์ต', en: 'Support tickets' }, keywords: 'tickets support transcript', icon: Ticket },
] as const

const allFeatures = { href: '/features', title: { th: 'ฟีเจอร์', en: 'Features' }, keywords: 'feature availability beta ฟีเจอร์', icon: Layers3 } as const
const docs = { href: '/docs', title: { th: 'คู่มือ', en: 'Docs' }, keywords: 'setup support roadmap changelog คู่มือ', icon: FileText } as const

const resources = [
  { href: '/commands', title: { th: 'คู่มือคำสั่ง', en: 'Command guide' }, keywords: 'slash commands permissions คูลดาวน์', icon: Terminal },
  { href: '/faq', title: { th: 'สิทธิ์ที่บอทขอ & FAQ', en: 'Permissions & FAQ' }, keywords: 'permissions faq administrator ช่วยเหลือ', icon: Shield },
  { href: '/status', title: { th: 'สถานะระบบ', en: 'System status' }, keywords: 'status latency uptime สถานะ', icon: Activity },
] as const

const pricing = { href: '/plans', title: { th: 'แพ็กเกจ', en: 'Plans' }, keywords: 'pricing premium prism pro vote โหวต', icon: Gem } as const
const dashboard = { href: '/dashboard', title: { th: 'แดชบอร์ดแอดมิน', en: 'Admin dashboard' }, keywords: 'dashboard discord admin เซิร์ฟเวอร์ จัดการ เข้าสู่ระบบ', icon: Shield } as const
const otherPages = [
  dashboard,
  { href: '/leaderboard', title: { th: 'กระดานอันดับ', en: 'Leaderboards' }, keywords: 'leaderboard ranks levels guild เครดิต เลเวล', icon: Trophy },
  { href: '/terms', title: { th: 'ข้อกำหนดการใช้งาน', en: 'Terms of service' }, keywords: 'terms legal กฎหมาย', icon: FileText },
  { href: '/privacy', title: { th: 'นโยบายความเป็นส่วนตัว', en: 'Privacy policy' }, keywords: 'privacy data ลบข้อมูล', icon: Shield },
] as const
const pages = [{ href: '/', title: { th: 'หน้าแรก', en: 'Home' }, keywords: 'home prism', icon: House }, allFeatures, ...features, docs, ...resources, pricing, ...otherPages]

function PrimaryLinks({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  const locale = useLocale()
  const links = [
    allFeatures,
    resources[0],
    pricing,
    docs,
  ]
  return <>{links.map(({ href, title, icon: Icon }) => (
    <Link key={href} href={href} onClick={onNavigate} aria-current={(pathname === href || (href === '/features' && pathname.startsWith('/features/'))) ? 'page' : undefined}>
      <Icon size={16} aria-hidden="true" />{title[locale]}
    </Link>
  ))}</>
}

const guildSections = [
  { hash: 'overview', title: { th: 'ภาพรวมสถิติเซิร์ฟเวอร์', en: 'Server overview' }, keywords: 'overview analytics กราฟ', icon: Activity },
  { hash: 'decorator', title: { th: 'จัดโครงสร้างห้อง', en: 'Room setup' }, keywords: 'decorator theme cooldown', icon: Boxes },
  { hash: 'music', title: { th: 'เพลงและบทบาทดีเจ', en: 'Music & DJ roles' }, keywords: 'music dj player คิว', icon: Headphones },
  { hash: 'economy', title: { th: 'เครดิต การ์ด และเลเวล', en: 'Credits, cards & leveling' }, keywords: 'economy cards leveling xp', icon: Coins },
  { hash: 'tickets', title: { th: 'Ticket และบันทึกเหตุการณ์', en: 'Tickets & logs' }, keywords: 'transcript logs ซัพพอร์ต', icon: Ticket },
  { hash: 'embeds', title: { th: 'ตัวแก้ Embed', en: 'Embed editor' }, keywords: 'announcements discord ประกาศ ข้อความ embed', icon: MessageSquareText },
  { hash: 'notifications', title: { th: 'แจ้งเตือนไลฟ์', en: 'Live alerts' }, keywords: 'twitch embeds notifications ไลฟ์', icon: BellRing },
  { hash: 'club', title: { th: 'สิทธิ์ Prism Club', en: 'Prism Club benefits' }, keywords: 'free premium entitlement subscription', icon: Shield },
] as const

const inviteSetup = { href: '/invite/setup', title: { th: 'ตั้งค่าการเชิญบอท', en: 'Invite setup' } } as const

function activeRoute(pathname: string) {
  if (pathname === inviteSetup.href) return inviteSetup
  return pages.find((item) => item.href === pathname)
    ?? (pathname.startsWith('/dashboard/') ? dashboard : undefined)
}

type ExternalLinks = { supportInvite: string | null; voteUrl: string | null }

const shellCopy = {
  brand: { th: 'Prism หน้าแรก', en: 'Prism home' },
  primary: { th: 'เมนูหลัก', en: 'Main navigation' },
  mobile: { th: 'เมนูบนมือถือ', en: 'Mobile navigation' },
  breadcrumb: { th: 'เส้นทางหน้า', en: 'Breadcrumb' },
  support: { th: 'Discord ซัพพอร์ต', en: 'Discord support' },
  invite: { th: 'เชิญบอท', en: 'Invite bot' },
  signIn: { th: 'แดชบอร์ด', en: 'Dashboard' },
  login: { th: 'เข้าสู่ระบบ Discord', en: 'Discord sign-in' },
  openMenu: { th: 'เปิดเมนู', en: 'Open menu' },
  closeMenu: { th: 'ปิดเมนู', en: 'Close menu' },
  guild: { th: 'จัดการเซิร์ฟเวอร์', en: 'Manage server' },
  unknown: { th: 'หน้าเว็บ', en: 'Page' },
  searchTitle: { th: 'ค้นหาและไปยังหน้าอื่น', en: 'Search and navigate' },
  searchButton: { th: 'ค้นหา...', en: 'Search...' },
  searchLabel: { th: 'ค้นหาหน้า', en: 'Search pages' },
  searchPlaceholder: { th: 'ค้นหาหน้า เพลง การ์ด หรือคำสั่ง', en: 'Search pages, music, cards, or commands' },
  searchClose: { th: 'ปิดการค้นหา', en: 'Close search' },
  noResults: { th: 'ไม่พบหน้าที่ตรงกับคำค้น', en: 'No pages match your search' },
  searchHint: { th: 'ใช้ปุ่มลูกศรเพื่อเลือก และ Enter เพื่อเปิดหน้า', en: 'Use arrow keys to select a page and Enter to open it' },
  footer: { th: 'ลิงก์ส่วนท้าย', en: 'Footer links' },
  tagline: { th: 'เครื่องมือสำหรับชุมชน Discord', en: 'Community tools for Discord' },
  community: { th: 'ชุมชน', en: 'Community' },
} satisfies Record<string, Record<Locale, string>>

export function Navigation({ supportInvite }: Pick<ExternalLinks, 'supportInvite'>) {
  const locale = useLocale()
  const t = (key: keyof typeof shellCopy) => shellCopy[key][locale]
  const currentPath = usePathname()
  const pathname = pagePath(currentPath)
  const loginHref = localizePath(`/api/auth/discord?returnTo=${encodeURIComponent(currentPath)}`, locale)
  const router = useRouter()
  const discordPopup = useDiscordPopup()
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
  const matches = palettePages.filter((item) => (item.title[locale] + ' ' + item.keywords).toLowerCase().includes(query.trim().toLowerCase()))

  const closeNavigation = useCallback(() => {
    header.current?.querySelectorAll<HTMLDetailsElement>('details[open]').forEach((group) => { group.open = false })
    setMenuAt(null)
  }, [])

  const openPalette = useCallback(() => {
    if (!dialog.current || dialog.current.open) return
    closeNavigation()
    setQuery('')
    setSelected(0)
    dialog.current.showModal()
    search.current?.focus()
  }, [closeNavigation])

  useEffect(() => {
    function shortcut(event: globalThis.KeyboardEvent) {
      if (event.defaultPrevented || event.isComposing) return
      if (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')) return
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
  }, [closeNavigation, openPalette])

  function go(href: string) {
    dialog.current?.close()
    closeNavigation()
    router.push(localizePath(href, locale))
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
    <header ref={header} className="site-header"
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
        <Link href="/" className="wordmark" aria-label={t('brand')}>
          <span className="brand-icon"><PrismMark size={33} /></span>
          <span>Prism<span className="brand-period">.</span></span>
        </Link>
        <nav className="desktop-nav" aria-label={t('primary')}>
          <PrimaryLinks pathname={pathname} onNavigate={closeNavigation} />
        </nav>
        <div className="nav-actions">
          <button className="search-trigger" type="button" aria-label={t('searchTitle')} aria-keyshortcuts="Control+K Meta+K" ref={trigger} onClick={openPalette}>
            <Search size={17} aria-hidden /><span>{t('searchButton')}</span><kbd aria-hidden>Ctrl K</kbd>
          </button>
          <div className="desktop-actions">
            <a className="button" href={discordPopup.signedIn ? localizePath('/dashboard', locale) : loginHref} onClick={event => { if (!discordPopup.signedIn) discordPopup.open(event, 'login') }}><LogIn size={16} aria-hidden="true" />{discordPopup.signedIn ? 'Dashboard' : t('signIn')}</a>
            {supportInvite && <DiscordSupportLink href={supportInvite} className="button">{t('support')}</DiscordSupportLink>}
            <a className="button nav-invite" href={localizePath('/invite', locale)} onClick={event => discordPopup.open(event, 'invite')}><UserPlus size={16} />{t('invite')}</a>
            </div>
          <button className="mobile-toggle" type="button" ref={mobileTrigger} onClick={() => menuOpen ? closeNavigation() : setMenuAt(pathname)} aria-expanded={menuOpen} aria-controls="mobile-navigation" aria-label={menuOpen ? t('closeMenu') : t('openMenu')}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <nav id="mobile-navigation" className="mobile-nav" aria-label={t('mobile')} hidden={!menuOpen}>
        {menuOpen && <PrimaryLinks pathname={pathname} onNavigate={closeNavigation} />}
        <div className="mobile-actions">
          <a className="button" href={discordPopup.signedIn ? localizePath('/dashboard', locale) : loginHref} onClick={event => { setMenuAt(null); if (!discordPopup.signedIn) discordPopup.open(event, 'login') }}><LogIn size={16} aria-hidden="true" />{discordPopup.signedIn ? 'Dashboard' : t('signIn')}</a>
          {supportInvite && <DiscordSupportLink href={supportInvite} className="button">{t('support')}</DiscordSupportLink>}
          <a className="button button-primary" href={localizePath('/invite', locale)} onClick={event => { setMenuAt(null); discordPopup.open(event, 'invite') }}><UserPlus size={16} />{t('invite')}</a>
        </div>
      </nav>
    </header>
    {discordPopup.notice && <p role="status" className="mx-auto my-2 max-w-xl px-4 text-center text-sm text-cyan-100">{discordPopup.notice}</p>}
    {pathname !== '/' && <nav className="breadcrumbs" aria-label={t('breadcrumb')}>
      <Link href="/"><House size={14} />{localize(locale, 'หน้าแรก', 'Home')}</Link><ChevronRight size={13} />
      {active && active.href !== pathname
        ? <><Link href={active.href}>{active.title[locale]}</Link><ChevronRight size={13} /><span aria-current="page">{t('guild')}</span></>
        : <span aria-current="page">{active?.title[locale] ?? t('unknown')}</span>}
    </nav>}
    <dialog ref={dialog} className="command-dialog" aria-label={t('searchTitle')} onClose={() => trigger.current?.focus()}
      onClick={(event) => { if (event.target === event.currentTarget) dialog.current?.close() }}>
      <div className="command-inner">
        <div className="command-search">
          <Search size={21} aria-hidden />
          <input ref={search} aria-label={t('searchLabel')} placeholder={t('searchPlaceholder')} value={query}
            onChange={(event) => { setQuery(event.target.value); setSelected(0) }} onKeyDown={onSearchKey} />
          <button type="button" onClick={() => dialog.current?.close()} aria-label={t('searchClose')}><X size={19} /></button>
        </div>
        <ul className="command-results">
          {matches.map(({ href, title, icon: Icon }, index) => <li key={href}>
            <button type="button" data-selected={selected === index} onClick={() => go(href)}><Icon size={18} />{title[locale]}<ArrowRight size={15} className="ml-auto" /></button>
          </li>)}
        </ul>
        {matches.length === 0 && <p className="muted px-4 pb-4" role="status">{t('noResults')}</p>}
        <p className="sr-only" role="status">{matches[selected]?.title[locale] ?? ''}</p>
        <div className="command-hint">{t('searchHint')}</div>
      </div>
    </dialog>
  </>
}

export function Footer({ supportInvite, voteUrl }: ExternalLinks) {
  const locale = useLocale()
  const t = (key: keyof typeof shellCopy) => shellCopy[key][locale]
  return <footer className="footer">
    <div className="page-shell footer-inner">
      <div>
        <Link href="/" className="wordmark"><span className="brand-icon"><PrismMark size={33} /></span><span>Prism<span className="brand-period">.</span></span></Link>
        <p className="muted mt-2 text-sm">{t('tagline')}</p>
      </div>
      <nav aria-label={t('footer')} className="footer-links">
        <div className="flex flex-wrap gap-x-4 gap-y-1">
          {[allFeatures, docs, ...resources, pricing, ...otherPages].map(({ href, title }) => <Link key={href} href={href}>{title[locale]}</Link>)}
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-zinc-200">{t('community')}</span>
          <VoteLink href={voteUrl} className="inline-flex gap-1.5">Top.gg</VoteLink>
          {supportInvite && <DiscordSupportLink href={supportInvite} className="inline-flex gap-1.5">{t('support')}</DiscordSupportLink>}
          <a href={localizePath('/invite', locale)} className="inline-flex items-center gap-1.5 text-cyan-200"><UserPlus size={15} aria-hidden />{t('invite')}</a>
        </div>
      </nav>
    </div>
  </footer>
}
