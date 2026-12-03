import { guidePath, guides } from './docs'

// Legacy localized records remain readable while all public surfaces use English.
export type Locale = 'en' | 'th'
export type Localized<T = string> = Record<Locale, T>

export const defaultLocale: Locale = 'en'

export function getLocale(): Locale {
  return defaultLocale
}

export function localize<T>(_locale: Locale, _th: T, en: T): T {
  return en
}

export function pagePath(path: string): string {
  const clean = path.replace(/^\/(?:th|en)(?=\/|[?#]|$)/, '')
  return clean.startsWith('/') ? clean : '/' + clean
}

export function localizePath(path: string, _locale: Locale): string {
  void _locale
  if (!path.startsWith('/') || path.startsWith('//')) return path

  const url = new URL(path, 'https://prism.invalid')
  const pathname = pagePath(url.pathname)
  if (pathname === '/invite' || /^\/api\/auth\/(discord|logout)$/.test(pathname)) {
    url.searchParams.delete('locale')
  }
  return (pathname === '/premium' ? '/plans' : pathname) + url.search + url.hash
}

export const publicPages = [
  '/', '/cards', '/commands', '/demo', '/docs', '/faq', '/features', '/features/music', '/features/rooms', '/features/tickets',
  '/leaderboard', '/plans', '/privacy', '/status', '/terms',
  ...guides.slice(1).map(guide => guidePath(guide.slug)),
] as const
