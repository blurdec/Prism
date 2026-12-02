import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import '@fontsource/ibm-plex-sans-thai/thai-600.css'
import '@fontsource/ibm-plex-sans-thai/700.css'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '../globals.css'
import '../landing.css'
import '../entrance-splash.css'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { EntranceSplash } from '@/components/shell/entrance-splash'
import { Footer, Navigation } from '@/components/shell/navigation'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { readVoteUrl } from '@/lib/discord/vote-url'
import { getLocale, locales, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

type LayoutProps = { children: ReactNode; params: Promise<{ locale: string }> }

export function generateStaticParams() {
  return locales.map((locale) => ({ locale }))
}

export async function generateMetadata({ params }: Omit<LayoutProps, 'children'>): Promise<Metadata> {
  const locale = await getLocale(params)
  return {
    ...pageMetadata({
      title: 'Prism',
      description: localize(locale, 'เปิดเพลง สะสมเครดิตและการ์ด จัดห้อง และดูแลทิกเก็ตสำหรับชุมชน Discord', 'Play music, collect cards, set up channels, and manage support tickets for your Discord community.'),
      path: '/',
      locale,
    }),
    title: { default: 'Prism', template: '%s | Prism' },
    icons: { icon: '/favicon-prism-v2.svg', shortcut: '/favicon-prism-v2.svg', apple: '/favicon-prism-v2.svg' },
  }
}

export default async function SiteLayout({ children, params }: LayoutProps) {
  const locale = await getLocale(params)

  const links = { supportInvite: readSupportInvite(), voteUrl: readVoteUrl() }
  return <html lang={locale}>
    <body>
      <EntranceSplash label="Initializing Prism..." />
      <LocaleProvider locale={locale}>
        <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
        <Navigation {...links} />
        <div className="site-body" id="main-content" tabIndex={-1}>{children}</div>
        <Footer {...links} />
      </LocaleProvider>
    </body>
  </html>
}
