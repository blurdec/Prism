import type { Metadata } from 'next'
import { localize, localizePath, type Locale } from './i18n'

export const preferredSiteUrl = new URL('https://prism-bot-community.vercel.app')

function resolveSiteUrl() {
  try {
    const configured = new URL(process.env.PRISM_PUBLIC_SITE_URL ?? '')
    if (configured.protocol === 'https:' && configured.pathname === '/' && !configured.search && !configured.hash
      && !configured.username && !configured.password) return configured
  } catch {
    // Keep a stable canonical domain when configuration is absent.
  }
  return preferredSiteUrl
}

export const siteUrl = resolveSiteUrl()

export function pageMetadata({ title, description, path, locale = 'th', index = true }: {
  title: string
  description: string
  path: `/${string}`
  locale?: Locale
  index?: boolean
}): Metadata {
  const socialTitle = path === '/' ? title : `${title} | Prism`
  const canonical = localizePath(path, locale)
  const th = localizePath(path, 'th')
  const en = localizePath(path, 'en')
  const image = {
    url: '/social-card',
    width: 1200,
    height: 630,
    type: 'image/png',
    alt: localize(locale, 'Prism เครื่องมือสำหรับชุมชน Discord', 'Prism community tools for Discord'),
  }

  return {
    metadataBase: siteUrl,
    title,
    description,
    alternates: {
      canonical,
      languages: { th, en, 'x-default': th },
    },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: {
      type: 'website',
      locale: localize(locale, 'th_TH', 'en_US'),
      alternateLocale: [localize(locale, 'en_US', 'th_TH')],
      siteName: 'Prism',
      title: socialTitle,
      description,
      url: canonical,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: socialTitle, description, images: [image] },
  }
}
