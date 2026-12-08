'use client'

import { usePathname } from 'next/navigation'
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import Link from '@/components/i18n/link'
import { LanguageToggle } from '@/components/i18n/language-toggle'
import { useLocale } from '@/components/i18n/locale-provider'
import { localize, pagePath, type Locale } from '@/lib/i18n'
import { FUI_SPRITE } from './symbols'

/** The view name the FUI stylesheet keys off (body[data-v] in the concept). */
function viewFor(pathname: string) {
  const path = pagePath(pathname)
  if (path === '/') return 'home'
  if (path === '/login') return 'login'
  if (/^\/dashboard\/[^/]+/.test(path)) return 'server'
  return 'page'
}

/** Root of every public page: holds the concept's data-v / booting state, film grain and SVG sprite. */
export function FuiRoot({ children }: { children: ReactNode }) {
  const pathname = usePathname()
  const view = viewFor(pathname)
  const grain = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 160
    const x = c.getContext('2d')
    if (!x || !grain.current) return
    const d = x.createImageData(160, 160)
    for (let i = 0; i < d.data.length; i += 4) { const v = Math.random() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255 }
    x.putImageData(d, 0, 0)
    grain.current.style.backgroundImage = `url(${c.toDataURL()})`
  }, [])

  return (
    <div className={`fui${view === 'home' ? ' booting' : ''}`} data-v={view} id="fui-root">
      <div className="grain" ref={grain} aria-hidden="true" />
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true" dangerouslySetInnerHTML={{ __html: FUI_SPRITE }} />
      {children}
    </div>
  )
}

type Item = { href: string; title: { th: string; en: string }; kind: 'PAGE' | 'FEATURE' }
const PAGES: Item[] = [
  { href: '/', title: { th: 'หน้าแรก', en: 'Home' }, kind: 'PAGE' },
  { href: '/features', title: { th: 'ฟีเจอร์', en: 'Features' }, kind: 'PAGE' },
  { href: '/commands', title: { th: 'คำสั่ง', en: 'Commands' }, kind: 'PAGE' },
  { href: '/docs', title: { th: 'คู่มือ', en: 'Docs' }, kind: 'PAGE' },
  { href: '/status', title: { th: 'สถานะระบบ', en: 'Status' }, kind: 'PAGE' },
  { href: '/login', title: { th: 'เข้าสู่ระบบ', en: 'Log in' }, kind: 'PAGE' },
  { href: '/dashboard', title: { th: 'แดชบอร์ด', en: 'Dashboard' }, kind: 'PAGE' },
  { href: '/faq', title: { th: 'สิทธิ์ที่บอทขอ & FAQ', en: 'Permissions & FAQ' }, kind: 'PAGE' },
  { href: '/plans', title: { th: 'แพ็กเกจ', en: 'Plans' }, kind: 'PAGE' },
  { href: '/leaderboard', title: { th: 'กระดานอันดับ', en: 'Leaderboards' }, kind: 'PAGE' },
  { href: '/cards', title: { th: 'กาชาและคลังการ์ดสะสม', en: 'Gacha & Card Codex' }, kind: 'FEATURE' },
  { href: '/features/music', title: { th: 'ระบบเพลงและซาวด์แล็บ', en: 'Music & Sound Lab' }, kind: 'FEATURE' },
  { href: '/features/rooms', title: { th: 'จัดห้องอัตโนมัติ', en: 'Room setup' }, kind: 'FEATURE' },
  { href: '/features/tickets', title: { th: 'ระบบทิกเก็ตซัพพอร์ต', en: 'Support tickets' }, kind: 'FEATURE' },
  { href: '/terms', title: { th: 'ข้อกำหนดการใช้งาน', en: 'Terms of service' }, kind: 'PAGE' },
  { href: '/privacy', title: { th: 'นโยบายความเป็นส่วนตัว', en: 'Privacy policy' }, kind: 'PAGE' },
]

function Palette({ open, onClose, locale }: { open: boolean; onClose: () => void; locale: Locale }) {
  const [query, setQuery] = useState('')
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { if (open) { setQuery(''); input.current?.focus() } }, [open])
  const q = query.trim().toLowerCase()
  const results = PAGES.filter(item => !q || item.title.en.toLowerCase().includes(q) || item.title.th.includes(q)).slice(0, 10)
  return (
    <div className={`pal${open ? ' on' : ''}`} role="dialog" aria-modal="true" aria-label={localize(locale, 'ค้นหา Prism', 'Search Prism')}
      onClick={event => { if (event.target === event.currentTarget) onClose() }} onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
      <div className="panel box">
        <label className="field"><svg><use href="#i-search" /></svg>
          <input ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)}
            placeholder={localize(locale, 'ค้นหาหน้าและฟีเจอร์', 'Search pages and features')} aria-label={localize(locale, 'ค้นหา', 'Search')} />
        </label>
        <ul>{results.length ? results.map(item => (
          <li key={item.href}><Link href={item.href} onClick={onClose}>{item.title[locale]}<span>{item.kind}</span></Link></li>
        )) : <li style={{ padding: 14, color: 'var(--dim)' }}>{localize(locale, 'ไม่พบผลลัพธ์', 'No results')}</li>}</ul>
      </div>
    </div>
  )
}

const NAV = [
  { href: '/features', icon: 'i-feat', title: { th: 'ฟีเจอร์', en: 'Features' } },
  { href: '/commands', icon: 'i-cmd', title: { th: 'คำสั่ง', en: 'Commands' } },
  { href: '/docs', icon: 'i-doc', title: { th: 'คู่มือ', en: 'Docs' } },
  { href: '/status', icon: 'i-pulse', title: { th: 'สถานะ', en: 'Status' } },
] as const

export function FuiNav() {
  const locale = useLocale()
  const path = pagePath(usePathname())
  const [solid, setSolid] = useState(false)
  const [pal, setPal] = useState(false)
  useEffect(() => {
    const onScroll = () => setSolid(window.scrollY > 40)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    const onKey = (event: KeyboardEvent) => { if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setPal(true) } }
    window.addEventListener('keydown', onKey)
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('keydown', onKey) }
  }, [])
  const returnTo = path === '/' || path === '/login' ? '/dashboard' : path

  return <>
    <nav className={`top${solid ? ' solid' : ''}`} aria-label={localize(locale, 'เมนูหลัก', 'Main')}>
      <div className="wrap">
        <Link className="logo" href="/" aria-label={localize(locale, 'Prism หน้าแรก', 'Prism home')}><svg className="lt" role="img" aria-label="Prism"><use href="#i-wm" /></svg></Link>
        <div className="links">
          {NAV.map(item => (
            <Link key={item.href} href={item.href} className={path === item.href || path.startsWith(item.href + '/') ? 'on' : undefined}
              aria-current={path === item.href ? 'page' : undefined}>
              <svg><use href={`#${item.icon}`} /></svg><span>{item.title[locale]}</span>
            </Link>
          ))}
        </div>
        <div className="right">
          <button className="ib" type="button" aria-label={localize(locale, 'ค้นหา', 'Search')} onClick={() => setPal(true)}><svg><use href="#i-search" /></svg></button>
          <Link className="btn" href={`/login?returnTo=${encodeURIComponent(returnTo)}`}><svg><use href="#i-in" /></svg>{localize(locale, 'เข้าสู่ระบบ', 'Log in')}</Link>
          <Link className="btn pri" href="/invite"><svg><use href="#i-add" /></svg>{localize(locale, 'เพิ่มใน Discord', 'Add to Discord')}</Link>
          <LanguageToggle className="ib lang fui-lang" />
        </div>
      </div>
    </nav>
    <Palette open={pal} onClose={() => setPal(false)} locale={locale} />
  </>
}

const FOOTER = [
  { href: '/faq', title: { th: 'สิทธิ์ที่บอทขอ & FAQ', en: 'Permissions & FAQ' } },
  { href: '/plans', title: { th: 'แพ็กเกจ', en: 'Plans' } },
  { href: '/leaderboard', title: { th: 'กระดานอันดับ', en: 'Leaderboards' } },
  { href: '/terms', title: { th: 'ข้อกำหนดการใช้งาน', en: 'Terms of service' } },
  { href: '/privacy', title: { th: 'นโยบายความเป็นส่วนตัว', en: 'Privacy policy' } },
] as const

export function FuiFooter() {
  const locale = useLocale()
  return (
    <footer className="site"><div className="wrap">
      <div><Link className="logo" href="/" aria-label="Prism"><svg className="lt" role="img" aria-label="Prism"><use href="#i-wm" /></svg></Link>
        <p>{localize(locale, 'เครื่องมือชุมชนสำหรับ Discord', 'Community tools for Discord')}</p></div>
      <div className="flinks">{FOOTER.map(item => <Link key={item.href} href={item.href}>{item.title[locale]}</Link>)}</div>
    </div></footer>
  )
}

/** Opens and closes the dashboard sidebar drawer (the concept's body.dopen) on narrow screens. */
export function DrawerControls() {
  const pathname = usePathname()
  useEffect(() => {
    const root = document.getElementById('fui-root')
    if (!root) return
    const set = (open: boolean) => {
      root.classList.toggle('dopen', open)
      document.getElementById('sopen')?.setAttribute('aria-expanded', String(open))
      if (open) document.getElementById('sclose')?.focus()
    }
    const click = (event: MouseEvent) => {
      const target = event.target as Element
      if (target.closest('#sopen')) set(true)
      else if (target.closest('#sclose, #scrim, .side .sg a, .side .sws')) set(false)
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && root.classList.contains('dopen')) { set(false); document.getElementById('sopen')?.focus() } }
    document.addEventListener('click', click)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('click', click); document.removeEventListener('keydown', key); root.classList.remove('dopen') }
  }, [pathname])
  return null
}

const CRUMB_EXTRA: Item[] = [{ href: '/invite/setup', title: { th: 'ตั้งค่าหลังเชิญ', en: 'Setup after invite' }, kind: 'PAGE' }]

/** "Home › Page" for public pages that don't draw their own concept breadcrumb (hidden by CSS when the page has one). */
export function FuiAutoCrumb() {
  const locale = useLocale()
  const path = pagePath(usePathname())
  if (path === '/' || path === '/login') return null
  const trail = [...PAGES, ...CRUMB_EXTRA].filter(item => item.href !== '/' && (path === item.href || path.startsWith(item.href + '/')))
    .sort((a, b) => a.href.length - b.href.length)
  if (!trail.length) return null
  return (
    <div className="wrap fui-autocrumb"><div className="crumb">
      <Link href="/">{localize(locale, 'หน้าแรก', 'Home')}</Link>
      {trail.map((item, i) => <Fragment key={item.href}><span>›</span>{i === trail.length - 1 ? <span>{item.title[locale]}</span> : <Link href={item.href}>{item.title[locale]}</Link>}</Fragment>)}
    </div></div>
  )
}
