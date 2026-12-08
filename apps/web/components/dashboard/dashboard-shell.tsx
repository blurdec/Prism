import { CircleAlert, Server } from 'lucide-react'
import { localize, localizePath, type Locale } from '@/lib/i18n'
import type { ReactNode } from 'react'
import type { DashboardIdentity } from '@/types/dashboard'

export function DashboardNotice({ title, children, error }: { title: string; children: ReactNode; error?: boolean }) {
  const Icon = error ? CircleAlert : Server
  return (
    <section className="panel fui-notice" role={error ? 'alert' : undefined}>
      <div className="hd"><h3><Icon aria-hidden="true" size={16} strokeWidth={1.6} />{title}</h3>{error && <span className="chip bad"><i />ERROR</span>}</div>
      <div className="bd">{children}</div>
    </section>
  )
}

const avatarGrad = 'linear-gradient(135deg,#7ff3ff,#b48cff)'
export function FuiAvatar({ viewer, size }: { viewer: DashboardIdentity; size?: number }) {
  return (
    <span className="av" aria-hidden="true" style={{ background: viewer.avatarUrl ? `center/cover url(${JSON.stringify(viewer.avatarUrl)})` : avatarGrad, ...(size ? { width: size, height: size } : {}) }}>
      {viewer.avatarUrl ? '' : [...viewer.name][0]?.toUpperCase()}
    </span>
  )
}

/** The concept's `.acct` block on the server chooser: avatar, name, Sign out. */
export function FuiAccount({ viewer, locale }: { viewer: DashboardIdentity; locale: Locale }) {
  return (
    <form method="post" action={localizePath('/api/auth/logout', locale)} className="acct">
      <FuiAvatar viewer={viewer} />
      <div className="min-w-0"><b className="block truncate" style={{ fontSize: 14 }}>{viewer.name}</b><div className="m">{localize(locale, 'เข้าสู่ระบบแล้ว · DISCORD', 'SIGNED IN · DISCORD')}</div></div>
      <button type="submit" className="btn sm">{localize(locale, 'ออกจากระบบ', 'Sign out')}</button>
    </form>
  )
}
