import { FeatureDetail } from '@/components/features/feature-detail'
import { getLocale } from '@/lib/site-locale'
import { localize } from '@/lib/i18n'
import { pageMetadata } from '@/lib/site-metadata'

export async function generateMetadata() {
  const locale = await getLocale()
  return pageMetadata({
    locale,
    title: localize(locale, 'ระบบทิกเก็ต Discord', 'Discord support tickets'),
    description: localize(locale, 'ดูพรีวิวห้องช่วยเหลือส่วนตัว การรับเรื่อง และการดาวน์โหลดประวัติทิกเก็ต Prism', 'Learn about private support channels, staff triage, and ticket transcript downloads with Prism.'),
    path: '/features/tickets',
  })
}

export default async function TicketsPage() {
  return <FeatureDetail locale={await getLocale()} feature="tickets" />
}
