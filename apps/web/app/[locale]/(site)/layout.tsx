import type { ReactNode } from 'react'
import { notFound } from 'next/navigation'
import { isLocale } from '@/lib/i18n'

export default async function SupportedLocaleLayout({ children, params }: {
  children: ReactNode
  params: Promise<{ locale: string }>
}) {
  if (!isLocale((await params).locale)) notFound()
  return children
}
