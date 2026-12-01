import { ArrowLeft, CircleAlert, LogOut, RadioTower, Server } from 'lucide-react'
import Link from '@/components/i18n/link'
import { localize, localizePath, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import type { DashboardData } from '@/types/dashboard'
import styles from './dashboard.module.css'

export function DashboardShell({ data, locale, guildPage, children }: { data: DashboardData; locale: Locale; guildPage?: boolean; children: ReactNode }) {
  return (
    <main className="page-shell pb-12 pt-4 sm:pt-7">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Link href={guildPage ? '/dashboard' : '/'} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/5 hover:text-cyan-100">
          <ArrowLeft aria-hidden="true" size={16} className="text-cyan-200" /> {guildPage ? localize(locale, 'เซิร์ฟเวอร์ทั้งหมด', 'All servers') : localize(locale, 'หน้าหลัก Prism', 'Prism home')}
        </Link>
        {data.viewer && data.mode === 'live' && (
          <form method="post" action={localizePath('/api/auth/logout', locale)} className="flex items-center gap-3">
            <span className="muted max-w-36 truncate text-sm">{data.viewer.name}</span>
            <button className="button min-h-11 text-sm"><LogOut aria-hidden="true" size={16} /> {localize(locale, 'ออกจากระบบ', 'Sign out')}</button>
          </form>
        )}
      </div>
      {data.mode === 'preview' && (
        <div className="mb-5 flex items-start gap-3 rounded-lg border border-cyan-300/20 bg-cyan-300/6 px-4 py-3 text-sm font-medium text-cyan-50">
          <RadioTower aria-hidden="true" size={18} className="mt-0.5 shrink-0 text-cyan-200" />
          <p>{localize(locale, 'โหมดพรีวิว (รอเชื่อมต่อ Discord/Supabase)', 'Preview mode. Discord and Supabase aren’t connected.')}</p>
        </div>
      )}
      {children}
    </main>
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
