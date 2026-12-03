import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '../globals.css'
import '../landing.css'
import '../product.css'
import '../entrance-splash.css'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { EntranceSplash } from '@/components/shell/entrance-splash'
import { PublicAnalytics } from '@/components/shell/public-analytics'
import { Footer, Navigation } from '@/components/shell/navigation'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { readVoteUrl } from '@/lib/discord/vote-url'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type LayoutProps = { children: ReactNode }

export function generateMetadata(): Metadata {
  const locale = getLocale()
  return {
    ...pageMetadata({
      title: 'Prism',
      description: localize(locale, 'เปิดเพลง สะสมเครดิตและการ์ด จัดห้อง และดูแลทิกเก็ตสำหรับชุมชน Discord', 'Play music, collect cards, set up channels, and manage support tickets for your Discord community.'),
      path: '/',
      locale,
    }),
    title: { default: 'Prism', template: '%s | Prism' },
    icons: {
      icon: [
        { url: '/favicon.ico', sizes: 'any' },
        { url: '/prism-tab.png', type: 'image/png', sizes: '32x32' },
      ],
      apple: { url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' },
    },
  }
}

export default async function SiteLayout({ children }: LayoutProps) {
  const locale = getLocale()

  const links = { supportInvite: readSupportInvite(), voteUrl: readVoteUrl() }
  return <html lang={locale}>
    <body>
      <EntranceSplash label="Initializing Prism..." />
      <LocaleProvider locale={locale}>
        <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
        <Navigation supportInvite={links.supportInvite} />
        <div className="site-body" id="main-content" tabIndex={-1}>{children}</div>
        <Footer {...links} />
      </LocaleProvider>
      <PublicAnalytics />
    </body>
  </html>
}
