import { ArrowLeft, CircleAlert, LogOut, Server, UserRound } from 'lucide-react'
import { LanguageToggle } from '@/components/i18n/language-toggle'
import Link from '@/components/i18n/link'
import { localize, localizePath, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import type { DashboardData, DashboardIdentity } from '@/types/dashboard'
import styles from './dashboard.module.css'

export function DashboardShell({ data, locale, guildPage, children }: { data: DashboardData; locale: Locale; guildPage?: boolean; children: ReactNode }) {
  return (
    <main id={guildPage ? "main-content" : undefined} tabIndex={guildPage ? -1 : undefined} className={`page-shell ${styles.chooser} pb-12 pt-4 sm:pt-7`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={guildPage ? '/dashboard' : '/'} className="inline-flex min-h-11 items-center gap-2 -ms-2 rounded-lg px-2 text-sm font-medium text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100">
          <ArrowLeft aria-hidden="true" size={16} strokeWidth={1.5} absoluteStrokeWidth /> {guildPage ? localize(locale, 'เซิร์ฟเวอร์ทั้งหมด', 'All servers') : localize(locale, 'หน้าหลัก Prism', 'Prism home')}
        </Link>
        {data.viewer && data.mode === 'live' && <DashboardAccount viewer={data.viewer} locale={locale} languageToggle={guildPage} />}
      </div>
      {children}
    </main>
  )
}

const accountAction = "inline-flex min-h-11 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2 text-xs font-medium text-zinc-400 hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-300"

// compact: the narrow sidebar, where Sign out shows only its icon so the account name stays readable.
// languageToggle is off where the site header already shows one (the /dashboard server list).
export function DashboardAccount({ viewer, locale, compact, languageToggle = true }: { viewer: DashboardIdentity; locale: Locale; compact?: boolean; languageToggle?: boolean }) {
  const signOut = localize(locale, 'ออกจากระบบ', 'Sign out')
  return (
    <form method="post" action={localizePath('/api/auth/logout', locale)} className="flex min-w-0 items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full bg-white/[.06] text-zinc-400" aria-hidden>
        {viewer.avatarUrl ? <span className="size-full bg-cover" style={{ backgroundImage: `url(${JSON.stringify(viewer.avatarUrl)})` }} /> : <UserRound size={16} />}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium" title={viewer.name}>{viewer.name}</span>
      {languageToggle && <LanguageToggle className={`min-w-11 justify-center ${accountAction}`} />}
      <button type="submit" className={`${accountAction}${compact ? ' min-w-11 justify-center' : ''}`} title={compact ? signOut : undefined}>
        <LogOut aria-hidden size={15} /> {compact ? <span className="sr-only">{signOut}</span> : signOut}
      </button>
    </form>
  )
}

export function DashboardNotice({ title, children, error }: { title: string; children: ReactNode; error?: boolean }) {
  const Icon = error ? CircleAlert : Server
  return (
    <section className={`panel ${styles.consolePanel} p-5 sm:p-6`} role={error ? 'alert' : undefined}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Icon aria-hidden="true" size={16} strokeWidth={1.5} absoluteStrokeWidth className={error ? 'text-rose-300' : 'text-zinc-400'} />{title}
      </h2>
      <div className="muted mt-1.5 max-w-2xl text-sm leading-relaxed">{children}</div>
    </section>
  )
}
