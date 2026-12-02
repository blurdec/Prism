import type { MetadataRoute } from 'next'
import { publicPages } from '@/lib/i18n'
import { siteUrl } from '@/lib/site-metadata'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPages.map(path => ({ url: new URL(path, siteUrl).href }))
}
