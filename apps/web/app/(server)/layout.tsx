import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import '../globals.css'
import '../landing.css'
import '../product.css'
import { LocaleProvider } from '@/components/i18n/locale-provider'
import { defaultLocale, localize } from '@/lib/i18n'
import { prismIcons, siteUrl } from '@/lib/site-metadata'

export const metadata: Metadata = {
  metadataBase: siteUrl,
  title: { default: 'Server settings | Prism', template: '%s | Prism' },
  icons: prismIcons,
  robots: { index: false, follow: true },
}

export default function ServerLayout({ children }: { children: ReactNode }) {
  const locale = defaultLocale
  return (
    <html lang={locale}>
      <body>
        <LocaleProvider locale={locale}>
          <a className="skip-link" href="#main-content">{localize(locale, 'ข้ามไปเนื้อหา', 'Skip to content')}</a>
          {children}
        </LocaleProvider>
      </body>
    </html>
  )
}
