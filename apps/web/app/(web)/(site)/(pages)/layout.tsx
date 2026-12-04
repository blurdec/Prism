import type { ReactNode } from 'react'

/** Every page except the landing page renders inside `.site-v2`, which scopes the neutral tokens in app/site.css (imported by the (web) layout). */
export default function PagesLayout({ children }: { children: ReactNode }) {
  return <div className="site-v2">{children}</div>
}
