import { CircleAlert, Server } from 'lucide-react'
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
