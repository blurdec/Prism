'use client'

import { useLocale } from '@/components/i18n/locale-provider'
import { MissingPage } from '@/components/shell/missing-page'

export default function NotFound() {
  return <MissingPage locale={useLocale()} />
}
