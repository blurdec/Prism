import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '../globals.css'
import '../landing.css'
import '../product.css'
import '../entrance-splash.css'
import '../site.css'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { EntranceSplash } from '@/components/shell/entrance-splash'
import { PublicAnalytics } from '@/components/shell/public-analytics'
import { Footer, Navigation } from '@/components/shell/navigation'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { readVoteUrl } from '@/lib/discord/vote-url'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata, prismIcons } from '@/lib/site-metadata'

type LayoutProps = { children: ReactNode }

const splashOnce = "try{if(sessionStorage.getItem('prism-splash'))document.documentElement.setAttribute('data-splash-seen','')}catch(e){}"


export function generateMetadata(): Metadata {
  const locale = getLocale()
  return {
    ...pageMetadata({
      title: 'Prism',
      description: 'Elevate your Discord community.',
      path: '/',
      locale,
    }),
    title: { default: 'Prism', template: '%s | Prism' },
    icons: prismIcons,
  }
}

export default async function SiteLayout({ children }: LayoutProps) {
  const locale = getLocale()

  const links = { supportInvite: readSupportInvite(), voteUrl: readVoteUrl() }
  return <html lang={locale} suppressHydrationWarning>
    <body>
      {/* Runs before first paint: the splash plays once per tab session, not on every full page load. */}
      <script dangerouslySetInnerHTML={{ __html: splashOnce }} />
      <EntranceSplash />
      <LocaleProvider locale={locale}>
        <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
        <Navigation />
        <div className="site-body" id="main-content" tabIndex={-1}>{children}</div>
        <Footer {...links} />
      </LocaleProvider>
      <PublicAnalytics />
    </body>
  </html>
}
