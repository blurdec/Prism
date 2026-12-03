import { localizePath, type Locale } from '../i18n'

export const OAUTH_TTL = 10 * 60
export const nowSeconds = () => Math.floor(Date.now() / 1000)

export function oauthLocale(): Locale {
  return 'en'
}

// Accept only ordinary same-site page paths, never external redirects.
export function oauthReturnPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 300) return undefined
  const modulePath = value.match(/^(\/(?:th\/)?dashboard\/\d{17,20})\?view=([a-z-]{1,32})$/)
  if (modulePath?.[1] && modulePath[2]) return localizePath(modulePath[1], 'en') + '?view=' + modulePath[2]
  if (!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/.test(value)) return undefined
  const path = localizePath(value, 'en').replace(/\/$/, '') || '/'
  if (path.startsWith('/api/') || path === '/api' || path === '/invite') return undefined
  return path
}
