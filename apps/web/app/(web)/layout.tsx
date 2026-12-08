import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/600.css'
import '@fontsource/ibm-plex-sans-thai/700.css'
import '../globals.css'
import '../landing.css'
import '../product.css'
import '../fui.css'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { PublicAnalytics } from '@/components/shell/public-analytics'
import { FuiAutoCrumb, FuiFooter, FuiNav, FuiRoot } from '@/components/fui/fui-shell'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata, prismIcons } from '@/lib/site-metadata'

type LayoutProps = { children: ReactNode }


export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale()
  return {
    ...pageMetadata({
      title: 'Prism',
      description: localize(locale, 'ดูแลชุมชน Discord ของคุณด้วย Prism', 'Elevate your Discord community.'),
      path: '/',
      locale,
    }),
    title: { default: 'Prism', template: '%s | Prism' },
    icons: prismIcons,
  }
}

export default async function SiteLayout({ children }: LayoutProps) {
  const locale = await getLocale()

  return <html lang={locale} suppressHydrationWarning>
    <body>
      <LocaleProvider locale={locale}>
        <FuiRoot>
          <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
          <FuiNav />
          <div className="site-body" id="main-content" tabIndex={-1}><FuiAutoCrumb />{children}</div>
          <FuiFooter />
        </FuiRoot>
      </LocaleProvider>
      <PublicAnalytics />
    </body>
  </html>
}
