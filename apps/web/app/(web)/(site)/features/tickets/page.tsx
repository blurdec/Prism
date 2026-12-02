import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale, localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export function generateMetadata() {
  const locale = getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบทิกเก็ต Discord', 'Discord support tickets'),
    description: localize(locale, 'ดูพรีวิวห้องช่วยเหลือส่วนตัว การรับเรื่อง และการดาวน์โหลดประวัติทิกเก็ต Prism', 'Learn about private support channels, staff triage, and ticket transcript downloads with Prism.'),
    path: '/features/tickets',
  })
}

export default function TicketsPage() {
  return <FeatureDetail locale={getLocale()} feature="tickets" />
}
