import type { MetadataRoute } from 'next'
import { localizePath, publicPages } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.map((path) => {
    const en = new URL(localizePath(path, 'en'), siteUrl).href
    return {
      url: en,
      alternates: { languages: { en, 'x-default': en } },
    }
  })
}
