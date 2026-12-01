export const locales = ['th', 'en'] as const
export type Locale = (typeof locales)[number]
export type Localized<T = string> = Record<Locale, T>

export const defaultLocale: Locale = 'th'

export function isLocale(value: unknown): value is Locale {
  return value === 'th' || value === 'en'
}

export async function getLocale(params: Promise<{ locale: string }>): Promise<Locale> {
  const { locale } = await params
  return isLocale(locale) ? locale : defaultLocale
}

export function localize<T>(locale: Locale, th: T, en: T): T {
  return locale === 'en' ? en : th
}

export function pagePath(path: string): string {
  return path.replace(/^\/(th|en)(?=\/|[?#]|$)/, '') || '/'
}

export function localizePath(path: string, locale: Locale): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path

  const url = new URL(path, 'https://prism.invalid')
  if (url.pathname === '/invite' || /^\/api\/auth\/(discord|logout)$/.test(url.pathname)) {
    if (locale === 'en') url.searchParams.set('locale', 'en')
    else url.searchParams.delete('locale')
    return url.pathname + url.search + url.hash
  }
  if (url.pathname.startsWith('/api/')) return path

  const pathname = pagePath(url.pathname)
  const prefix = locale === 'en' ? '/en' : ''
  return (prefix && pathname === '/' ? prefix : prefix + pathname) + url.search + url.hash
}

export const publicPages = [
  '/', '/cards', '/commands', '/demo', '/faq', '/features/music', '/features/rooms', '/features/tickets',
  '/leaderboard', '/premium', '/privacy', '/status', '/terms',
] as const
