import type { Locale } from '../i18n'

export const OAUTH_TTL = 10 * 60
export const nowSeconds = () => Math.floor(Date.now() / 1000)

export function oauthLocale(parameters: URLSearchParams): Locale {
  const locales = parameters.getAll('locale')
  return locales.length === 1 && locales[0] === 'en' ? 'en' : 'th'
}

// Accept only ordinary same-site page paths, never external redirects.
export function oauthReturnPath(value: unknown): string | undefined {
  if (typeof value !== 'string' || value.length > 300 || !/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*\/?)?$/.test(value)) return undefined
  if (value.startsWith('/api/') || value === '/api' || value === '/invite') return undefined
  return value
}
