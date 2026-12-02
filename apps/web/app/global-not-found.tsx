import type { Metadata } from 'next'
import './globals.css'
import './landing.css'
import { MissingPage } from '@/components/shell/missing-page'

export const metadata: Metadata = {
  title: 'Page not found | Prism',
  description: 'Return to the Prism homepage or browse the command guide.',
  robots: { index: false },
}

export default function GlobalNotFound() {
  return <html lang="en"><body><MissingPage locale="en" /></body></html>
}
