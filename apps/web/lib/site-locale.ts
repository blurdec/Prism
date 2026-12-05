import 'server-only'
import { cookies } from 'next/headers'
import { defaultLocale, siteLocaleCookie, type Locale } from './i18n'

export async function getLocale(): Promise<Locale> {
  return (await cookies()).get(siteLocaleCookie)?.value === 'th' ? 'th' : defaultLocale
}
