import { ArrowLeft, CircleAlert, LogOut, Server, UserRound } from 'lucide-react'
import Link from '@/components/i18n/link'
import { localize, localizePath, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import type { DashboardData, DashboardIdentity } from '@/types/dashboard'
import styles from './dashboard.module.css'

export function DashboardShell({ data, locale, guildPage, children }: { data: DashboardData; locale: Locale; guildPage?: boolean; children: ReactNode }) {
  return (
    <main id={guildPage ? "main-content" : undefined} tabIndex={guildPage ? -1 : undefined} className="page-shell pb-12 pt-4 sm:pt-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={guildPage ? '/dashboard' : '/'} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-cyan-100">
          <ArrowLeft aria-hidden="true" size={16} className="text-cyan-200" /> {guildPage ? localize(locale, 'เซิร์ฟเวอร์ทั้งหมด', 'All servers') : localize(locale, 'หน้าหลัก Prism', 'Prism home')}
        </Link>
        {data.viewer && data.mode === 'live' && <DashboardAccount viewer={data.viewer} locale={locale} />}
      </div>
      {children}
    </main>
  )
}

export function DashboardAccount({ viewer, locale }: { viewer: DashboardIdentity; locale: Locale }) {
  return (
    <form method="post" action={localizePath('/api/auth/logout', locale)} className="flex min-w-0 items-center gap-2">
      <span className="grid size-8 shrink-0 place-items-center overflow-hidden rounded-full border border-indigo-300/25 bg-indigo-400/10 text-indigo-200" aria-hidden>
        {viewer.avatarUrl ? <span className="size-full bg-cover" style={{ backgroundImage: `url(${JSON.stringify(viewer.avatarUrl)})` }} /> : <UserRound size={16} />}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-medium" title={viewer.name}>{viewer.name}</span>
      <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-zinc-300 hover:bg-white/5 hover:text-white">
        <LogOut aria-hidden size={15} /> {localize(locale, 'ออกจากระบบ', 'Sign out')}
      </button>
    </form>
  )
}

export function DashboardNotice({ title, children, error }: { title: string; children: ReactNode; error?: boolean }) {
  const Icon = error ? CircleAlert : Server
  return (
    <section className={`panel ${styles.consolePanel} flex items-start gap-4 p-5 sm:p-7`} role={error ? 'alert' : undefined}>
      <span className={`grid size-10 shrink-0 place-items-center rounded-lg border ${error ? 'border-rose-300/25 bg-rose-400/10 text-rose-200' : 'border-cyan-300/20 bg-cyan-300/8 text-cyan-200'}`}>
        <Icon aria-hidden="true" size={20} />
      </span>
      <div className="min-w-0">
        <h2 className="text-lg font-semibold">{title}</h2>
        <div className="muted mt-2 text-sm leading-relaxed">{children}</div>
      </div>
    </section>
  )
}
