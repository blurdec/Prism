import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/500.css'
import '@fontsource/ibm-plex-sans-thai/600.css'
import '@fontsource/ibm-plex-sans-thai/700.css'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import './globals.css'
import './landing.css'
import { readSupportInvite } from '@/lib/discord/support-invite'
import { pageMetadata } from '@/lib/site-metadata'
import { Footer, Navigation } from '@/components/shell/navigation'

const homeTitle = 'Prism'

export const metadata: Metadata = {
  ...pageMetadata({ title: homeTitle, description: 'เปิดเพลง สะสมเครดิตและการ์ด จัดห้อง และดูแลทิกเก็ตสำหรับชุมชน Discord', path: '/' }),
  title: { default: homeTitle, template: '%s | Prism' },
}

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const supportInvite = readSupportInvite()
  return <html lang="th">
    <body>
      <a className="skip-link" href="#main-content">ข้ามไปเนื้อหา</a>
      <Navigation supportInvite={supportInvite} />
      <div className="site-body" id="main-content" tabIndex={-1}>{children}</div>
      <Footer supportInvite={supportInvite} />
    </body>
  </html>
}
