import type { Metadata } from 'next'
import { localizePath, type Locale } from './i18n'

export const preferredSiteUrl = new URL('https://prism-bot-community.vercel.app')

function resolveSiteUrl() {
  try {
    const configured = new URL(process.env.PRISM_PUBLIC_SITE_URL?.trim() || process.env.NEON_PUBLIC_SITE_URL || '')
    if (configured.protocol === 'https:' && configured.pathname === '/' && !configured.search && !configured.hash
      && !configured.username && !configured.password) return configured
  } catch {
    // Keep a stable canonical domain when configuration is absent.
  }
  return preferredSiteUrl
}

export const siteUrl = resolveSiteUrl()

export const prismIcons: Metadata['icons'] = {
  icon: [
    { url: '/favicon.ico', sizes: 'any' },
    { url: '/prism-tab.png', type: 'image/png', sizes: '32x32' },
  ],
  apple: { url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' },
}

export function pageMetadata({ title, description, path, locale = 'en', index = true }: {
  title: string
  description: string
  path: `/${string}`
  locale?: Locale
  index?: boolean
}): Metadata {
  const socialTitle = path === '/' ? title : `${title} | Prism`
  const canonical = localizePath(path, locale)
  const image = {
    url: '/social-card?v=2',
    width: 1200,
    height: 630,
    type: 'image/png',
    alt: 'Prism dashboard for Discord moderation, roles, live alerts and tickets',
  }

  return {
    metadataBase: siteUrl,
    title,
    description,
    alternates: { canonical },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: {
      type: 'website',
      locale: 'en_US',
      siteName: 'Prism',
      title: socialTitle,
      description,
      url: canonical,
      images: [image],
    },
    twitter: { card: 'summary_large_image', title: socialTitle, description, images: [image] },
  }
}
