import type { Metadata } from 'next'
import '@fontsource/ibm-plex-sans-thai/400.css'
import '@fontsource/ibm-plex-sans-thai/700.css'
import './globals.css'
import './landing.css'
import { MissingPage } from '@/components/shell/missing-page'

export const metadata: Metadata = {
  title: 'ไม่พบหน้า | Prism',
  description: 'กลับไปหน้าแรกของ Prism หรือเปิดคู่มือคำสั่ง',
  robots: { index: false },
}

export default function GlobalNotFound() {
  return <html lang="th"><body><MissingPage locale="th" /></body></html>
}
