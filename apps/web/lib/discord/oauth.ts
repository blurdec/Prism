import type { Locale } from '../i18n'

export const OAUTH_TTL = 10 * 60
export const nowSeconds = () => Math.floor(Date.now() / 1000)

export function oauthLocale(parameters: URLSearchParams): Locale {
  const locales = parameters.getAll('locale')
  return locales.length === 1 && locales[0] === 'en' ? 'en' : 'th'
}
