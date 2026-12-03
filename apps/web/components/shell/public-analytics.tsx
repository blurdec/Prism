'use client'

import { Analytics, type BeforeSend } from '@vercel/analytics/next'
import { usePathname } from 'next/navigation'
import { publicPages } from '@/lib/i18n'

const paths = new Set<string>(publicPages)

const publicPageView: BeforeSend = event => {
  if (event.type !== 'pageview') return null
  try {
    const url = new URL(event.url, window.location.origin)
    if (url.origin !== window.location.origin || !paths.has(url.pathname)) return null
    return { ...event, url: url.origin + url.pathname }
  } catch {
    return null
  }
}

export function PublicAnalytics() {
  return paths.has(usePathname()) ? <Analytics beforeSend={publicPageView} /> : null
}
