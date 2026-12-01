import type { Metadata } from 'next'

export const preferredSiteUrl = new URL('https://prism-bot-community.vercel.app')

function resolveSiteUrl() {
  try {
    const configured = new URL(process.env.NEON_PUBLIC_SITE_URL ?? '')
    if (configured.protocol === 'https:' && configured.pathname === '/' && !configured.search && !configured.hash
      && !configured.username && !configured.password) return configured
  } catch {
    // Fall back to the requested canonical origin.
  }
  return preferredSiteUrl
}

export const siteUrl = resolveSiteUrl()
const siteName = 'Prism'
const image = {
  url: '/social-card',
  width: 1200,
  height: 630,
  type: 'image/png',
  alt: 'Prism เครื่องมือสำหรับชุมชน Discord',
}

export function pageMetadata({ title, description, path, index = true }: {
  title: string
  description: string
  path: `/${string}`
  index?: boolean
}): Metadata {
  const socialTitle = path === '/' ? title : `${title} | Prism`
  return {
    metadataBase: siteUrl,
    title,
    description,
    alternates: { canonical: path },
    robots: index ? undefined : { index: false, follow: true },
    openGraph: { type: 'website', locale: 'th_TH', siteName, title: socialTitle, description, url: path, images: [image] },
    twitter: { card: 'summary_large_image', title: socialTitle, description, images: [image] },
  }
}
