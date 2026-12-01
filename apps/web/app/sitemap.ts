import type { MetadataRoute } from 'next'
import { locales, localizePath, publicPages } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.flatMap((path) => {
    const th = new URL(localizePath(path, 'th'), siteUrl).href
    const en = new URL(localizePath(path, 'en'), siteUrl).href
    return locales.map((locale) => ({
      url: locale === 'th' ? th : en,
      alternates: { languages: { th, en, 'x-default': th } },
    }))
  })
}
