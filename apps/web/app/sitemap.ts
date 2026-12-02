import type { MetadataRoute } from 'next'
import { localizePath, locales, publicPages } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.flatMap((path) => {
    const en = new URL(localizePath(path, 'en'), siteUrl).href
    const th = new URL(localizePath(path, 'th'), siteUrl).href
    return locales.map(locale => ({ url: locale === 'th' ? th : en, alternates: { languages: { en, th, 'x-default': en } } }))
  })
}
