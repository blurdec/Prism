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
import { FuiRoot } from '@/components/fui/fui-shell'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { localize } from '@/lib/i18n'
import { getLocale } from '@/lib/site-locale'
import { prismIcons, siteUrl } from '@/lib/site-metadata'

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: 'Server settings | Prism', template: '%s | Prism' },
  icons: prismIcons,
  robots: { index: false, follow: true },
}

export default async function ServerLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale()
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale}>
          <FuiRoot>
            <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
            {children}
          </FuiRoot>
        </LocaleProvider>
      </body>
    </html>
  )
}
